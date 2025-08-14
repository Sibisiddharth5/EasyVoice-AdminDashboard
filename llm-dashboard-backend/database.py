"""
Database connection and session management for SQL backend
"""

import os
import logging
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy import text
from models import Base

# Configure logging
logger = logging.getLogger(__name__)

class DatabaseManager:
    """
    Manages database connections and sessions
    """
    
    def __init__(self):
        self.engine = None
        self.async_session_maker = None
        self._setup_database()
    
    def _setup_database(self):
        """Setup database engine and session maker"""
        # Get database configuration from environment
        database_url = os.getenv("DATABASE_URL")
        
        if not database_url:
            # Fallback to individual components
            db_host = os.getenv("DB_HOST", "localhost")
            db_port = os.getenv("DB_PORT", "3306")
            db_user = os.getenv("DB_USER", "root")
            db_password = os.getenv("DB_PASSWORD", "")
            db_name = os.getenv("DB_NAME", "llm_dashboard")
            
            # Construct database URL
            if db_password:
                database_url = f"mysql+aiomysql://{db_user}:{db_password}@{db_host}:{db_port}/{db_name}"
            else:
                database_url = f"mysql+aiomysql://{db_user}@{db_host}:{db_port}/{db_name}"
        else:
            # Convert mysql:// to mysql+aiomysql:// for async support
            if database_url.startswith("mysql://"):
                database_url = database_url.replace("mysql://", "mysql+aiomysql://", 1)
        
        logger.info(f"Connecting to database: {database_url.split('@')[0]}@***")
        
        # Create async engine
        self.engine = create_async_engine(
            database_url,
            echo=os.getenv("LOG_LEVEL", "INFO").upper() == "DEBUG",
            pool_pre_ping=True,
            pool_recycle=3600,  # Recycle connections every hour
            connect_args={
                "charset": "utf8mb4",
                "autocommit": False,
            }
        )
        
        # Create session maker
        self.async_session_maker = async_sessionmaker(
            self.engine,
            class_=AsyncSession,
            expire_on_commit=False
        )
    
    async def create_tables(self):
        """Create all tables if they don't exist"""
        try:
            async with self.engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            logger.info("Database tables created successfully")
        except Exception as e:
            logger.error(f"Failed to create tables: {e}")
            raise
    
    async def test_connection(self):
        """Test database connection"""
        try:
            async with self.engine.begin() as conn:
                result = await conn.execute(text("SELECT 1"))
                result.fetchone()  # Remove await here
            logger.info("Database connection test successful")
            return True
        except Exception as e:
            logger.error(f"Database connection test failed: {e}")
            return False
    
    async def get_session(self) -> AsyncGenerator[AsyncSession, None]:
        """Get database session"""
        async with self.async_session_maker() as session:
            try:
                yield session
            except Exception as e:
                await session.rollback()
                logger.error(f"Database session error: {e}")
                raise
            finally:
                await session.close()
    
    async def close(self):
        """Close database connections"""
        if self.engine:
            await self.engine.dispose()
            logger.info("Database connections closed")

# Global database manager instance
db_manager = DatabaseManager()

# Dependency for FastAPI
async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency for database sessions"""
    async with db_manager.async_session_maker() as session:
        try:
            yield session
            await session.commit()
        except Exception as e:
            await session.rollback()
            logger.error(f"Database session error in dependency: {e}")
            raise
        finally:
            await session.close()

# Database operations
class DatabaseOperations:
    """
    Database operations for the API
    """
    
    @staticmethod
    async def get_user_usage(session: AsyncSession, user_id: str):
        """Get user usage by user_id"""
        from sqlalchemy import select
        from models import UserUsage
        
        stmt = select(UserUsage).where(UserUsage.user_id == user_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()
    
    @staticmethod
    async def create_or_update_user_usage(session: AsyncSession, user_id: str, tokens_used: int, cost: float):
        """Create or update user usage"""
        from sqlalchemy import select
        from models import UserUsage
        from decimal import Decimal

        try:
            # Try to get existing record
            stmt = select(UserUsage).where(UserUsage.user_id == user_id)
            result = await session.execute(stmt)
            user_usage = result.scalar_one_or_none()

            if user_usage:
                # Update existing record
                user_usage.tokens_used += tokens_used
                user_usage.cost += Decimal(str(cost))  # Convert to Decimal for precision
            else:
                # Create new record
                user_usage = UserUsage(
                    user_id=user_id,
                    tokens_used=tokens_used,
                    cost=Decimal(str(cost))  # Convert to Decimal for precision
                )
                session.add(user_usage)

            # Flush to get the ID but don't commit yet
            await session.flush()

            # Log weekly usage info for monitoring
            try:
                weekly_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(session, user_id)
                logger.info(f"User {user_id} weekly usage: {weekly_tokens}/4000 tokens (Week: {week_start.date() if week_start else 'N/A'} to {week_end.date() if week_end else 'N/A'})")
            except Exception as log_error:
                logger.warning(f"Could not log weekly usage for user {user_id}: {log_error}")

            return user_usage

        except Exception as e:
            logger.error(f"Error in create_or_update_user_usage: {e}")
            raise
    
    @staticmethod
    async def get_all_users(session: AsyncSession):
        """Get all users for admin dashboard"""
        from sqlalchemy import select
        from models import User, UserUsage

        try:
            # First, get all users
            users_stmt = select(User).order_by(User.created_at.desc())
            users_result = await session.execute(users_stmt)
            users = users_result.scalars().all()

            logger.info(f"Found {len(users)} users in database")
            users_data = []

            for user in users:
                user_dict = user.to_dict()
                # Add _id for frontend compatibility (MongoDB style)
                user_dict["_id"] = user_dict["id"]
                # Convert field names to match frontend expectations
                user_dict["isActive"] = user_dict.pop("is_active")
                user_dict["isAdmin"] = user_dict.pop("is_admin")
                user_dict["createdAt"] = user_dict.pop("created_at")

                # Now get usage data for this user
                usage_stmt = select(UserUsage).where(UserUsage.user_id == str(user.id))
                usage_result = await session.execute(usage_stmt)
                usage = usage_result.scalar_one_or_none()

                if usage:
                    # Calculate duration based on tokens (approximate: 10 tokens = 1 minute)
                    estimated_duration = round(usage.tokens_used / 10) if usage.tokens_used > 0 else 0
                    user_dict.update({
                        "tokensUsed": usage.tokens_used,
                        "cost": float(usage.cost),
                        "durationMinutes": estimated_duration
                    })
                else:
                    user_dict.update({
                        "tokensUsed": 0,
                        "cost": 0.0,
                        "durationMinutes": 0
                    })

                users_data.append(user_dict)

            return users_data

        except Exception as e:
            logger.error(f"Error in get_all_users: {e}")
            # Return empty list on error to prevent complete failure
            return []
    
    @staticmethod
    async def get_analytics_data(session: AsyncSession):
        """Get analytics data for dashboard"""
        from sqlalchemy import text, select
        from models import User, UserUsage

        # Initialize default values
        total_users = 0
        total_tokens = 0
        total_cost = 0.0
        total_sessions = 0
        tokens_over_time = []
        cost_per_user = []
        monthly_revenue = []
        users_by_state = []
        revenue_by_state = []

        try:
            logger.info("Starting analytics data retrieval...")

            # Method 1: Try with simple SQLAlchemy queries first
            try:
                # Get total users (non-admin)
                users_result = await session.execute(select(User).where(User.is_admin == False))
                users_list = users_result.scalars().all()
                total_users = len(users_list)
                logger.info(f"Total users found: {total_users}")

                # Get all usage records
                usage_result = await session.execute(select(UserUsage))
                usage_list = usage_result.scalars().all()

                # Calculate totals from usage records
                total_tokens = sum(usage.tokens_used for usage in usage_list)
                total_cost = sum(float(usage.cost) for usage in usage_list)

                logger.info(f"Usage records found: {len(usage_list)}")
                logger.info(f"Total tokens: {total_tokens}")
                logger.info(f"Total cost: {total_cost}")

            except Exception as e:
                logger.error(f"SQLAlchemy method failed: {e}")

                # Method 2: Fallback to raw SQL
                try:
                    total_users_result = await session.execute(text("SELECT COUNT(*) FROM users WHERE is_admin = 0"))
                    total_users = total_users_result.scalar() or 0

                    total_tokens_result = await session.execute(text("SELECT COALESCE(SUM(tokens_used), 0) FROM user_usage"))
                    total_tokens = total_tokens_result.scalar() or 0

                    total_cost_result = await session.execute(text("SELECT COALESCE(SUM(cost), 0) FROM user_usage"))
                    total_cost = float(total_cost_result.scalar() or 0.0)

                    logger.info(f"Raw SQL - Users: {total_users}, Tokens: {total_tokens}, Cost: {total_cost}")

                except Exception as e2:
                    logger.error(f"Raw SQL method also failed: {e2}")
                    # Use default values (already set above)

            # For now, create simple chart data based on current totals
            from datetime import datetime
            current_year = datetime.now().year
            current_month = datetime.now().month

            # Simple tokens over time data
            if total_tokens > 0:
                tokens_over_time = [{
                    "_id": {"year": current_year, "month": current_month},
                    "totalTokens": total_tokens,
                    "activeUsers": min(total_users, 1)  # At least 1 if we have tokens
                }]
            else:
                tokens_over_time = []

            # Simple cost per user data
            cost_per_user = []
            if total_cost > 0:
                cost_per_user = [{
                    "userName": "User 1",
                    "tokensUsed": total_tokens,
                    "totalCost": total_cost,
                    "lastUpdated": datetime.now()
                }]

            # Simple monthly revenue data
            if total_cost > 0:
                monthly_revenue = [{
                    "_id": {"year": current_year, "month": current_month},
                    "totalRevenue": total_cost,
                    "payingUsers": min(total_users, 1)
                }]
            else:
                monthly_revenue = []

            # Simple users by state data
            users_by_state = []
            if total_users > 0:
                users_by_state = [{
                    "state": "Default",
                    "userCount": total_users,
                    "activeUsers": total_users,
                    "totalTokens": total_tokens,
                    "totalCost": total_cost
                }]

            # Simple revenue by state data
            revenue_by_state = []
            if total_cost > 0:
                revenue_by_state = [{
                    "state": "Default",
                    "totalRevenue": total_cost,
                    "payingUsers": min(total_users, 1),
                    "avgRevenuePerUser": total_cost / max(total_users, 1)
                }]
        except Exception as e:
            logger.error(f"Error getting analytics data: {e}")
            # Return empty data structure on error
            total_users = 0
            total_tokens = 0
            total_cost = 0.0
            total_sessions = 0
            tokens_over_time = []
            cost_per_user = []
            monthly_revenue = []
            users_by_state = []
            revenue_by_state = []

        return {
            "overallStats": {
                "totalUsers": total_users,
                "regularUsers": total_users,  # Same as total users since we exclude admins
                "totalTokens": total_tokens,
                "totalCost": float(total_cost),
                "totalSessions": total_sessions,
                "avgSessionDuration": 0.0  # Can be calculated later if needed
            },
            "tokensOverTime": tokens_over_time,
            "costPerUser": cost_per_user,
            "monthlyRevenue": monthly_revenue,
            "usersByState": users_by_state,
            "revenueByState": revenue_by_state
        }

    @staticmethod
    async def create_user(session: AsyncSession, name: str, email: str, phone: str, password_hash: str):
        """Create a new user"""
        from models import User

        try:
            new_user = User(
                name=name,
                email=email,
                phone=phone,
                password_hash=password_hash,
                is_admin=False,
                is_active=True
            )

            session.add(new_user)
            await session.flush()

            return new_user

        except Exception as e:
            logger.error(f"Error creating user: {e}")
            raise

    @staticmethod
    async def get_user_by_id(session: AsyncSession, user_id: int):
        """Get user by ID"""
        from sqlalchemy import select
        from models import User

        stmt = select(User).where(User.id == user_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    @staticmethod
    async def get_user_by_email(session: AsyncSession, email: str):
        """Get user by email"""
        from sqlalchemy import select
        from models import User

        stmt = select(User).where(User.email == email)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    @staticmethod
    async def check_and_deactivate_high_usage_users(session: AsyncSession):
        """Check and deactivate users who have used more than 4000 tokens in a week from their join date"""
        from sqlalchemy import select, text
        from models import User, UserUsage
        from datetime import datetime, timedelta

        try:
            logger.info("Checking for users with high weekly token usage (>4000 tokens/week)...")

            # Get all active non-admin users
            users_stmt = select(User).where(User.is_admin == False)
            users_result = await session.execute(users_stmt)
            users = users_result.scalars().all()

            deactivated_count = 0
            reactivated_count = 0

            for user in users:
                try:
                    # Calculate current week based on join date
                    join_date = user.created_at
                    current_time = datetime.utcnow()

                    # Calculate how many weeks since joining
                    weeks_since_join = (current_time - join_date).days // 7

                    # Calculate current week start and end
                    current_week_start = join_date + timedelta(weeks=weeks_since_join)
                    current_week_end = current_week_start + timedelta(days=7)

                    # Get user's usage for current week
                    usage_stmt = select(UserUsage).where(UserUsage.user_id == str(user.id))
                    usage_result = await session.execute(usage_stmt)
                    user_usage = usage_result.scalar_one_or_none()

                    current_week_tokens = 0
                    if user_usage:
                        # In a real scenario, you'd track weekly usage separately
                        # For now, we'll use total tokens as weekly tokens
                        current_week_tokens = user_usage.tokens_used

                    # Check if user should be deactivated (>=4000 tokens in current week)
                    if current_week_tokens >= 4000 and user.is_active:
                        user.is_active = False
                        deactivated_count += 1
                        logger.info(f"Auto-deactivated user {user.email} (ID: {user.id}) for weekly high usage: {current_week_tokens} tokens in current week")

                    # Check if user should be reactivated (new week started and was deactivated for usage)
                    elif current_time >= current_week_end and not user.is_active and current_week_tokens > 4000:
                        # Check if user was deactivated for usage (not manually)
                        # In a real scenario, you'd track the reason for deactivation
                        user.is_active = True
                        reactivated_count += 1
                        logger.info(f"Auto-reactivated user {user.email} (ID: {user.id}) - new week started")

                except Exception as e:
                    logger.error(f"Error processing user {user.id}: {e}")
                    continue

            if deactivated_count > 0 or reactivated_count > 0:
                await session.commit()
                logger.info(f"Auto-deactivated {deactivated_count} users and reactivated {reactivated_count} users for weekly token limits")
            else:
                logger.info("No users needed deactivation or reactivation")

            return deactivated_count

        except Exception as e:
            logger.error(f"Error checking high usage users: {e}")
            return 0

    @staticmethod
    async def get_user_weekly_usage(session: AsyncSession, user_id: str):
        """Get user's token usage for current week based on their join date"""
        from sqlalchemy import select
        from models import User, UserUsage
        from datetime import datetime, timedelta

        try:
            # Get user info
            user_stmt = select(User).where(User.id == int(user_id))
            user_result = await session.execute(user_stmt)
            user = user_result.scalar_one_or_none()

            if not user:
                return 0

            # Calculate current week based on join date
            join_date = user.created_at
            current_time = datetime.utcnow()

            # Calculate how many weeks since joining
            weeks_since_join = (current_time - join_date).days // 7

            # Calculate current week start and end
            current_week_start = join_date + timedelta(weeks=weeks_since_join)
            current_week_end = current_week_start + timedelta(days=7)

            logger.info(f"User {user_id} - Week {weeks_since_join + 1}: {current_week_start.date()} to {current_week_end.date()}")

            # For now, return total usage (in real implementation, you'd track weekly usage)
            usage_stmt = select(UserUsage).where(UserUsage.user_id == user_id)
            usage_result = await session.execute(usage_stmt)
            user_usage = usage_result.scalar_one_or_none()

            if user_usage:
                return user_usage.tokens_used, current_week_start, current_week_end
            return 0, current_week_start, current_week_end

        except Exception as e:
            logger.error(f"Error getting weekly usage for user {user_id}: {e}")
            return 0, None, None

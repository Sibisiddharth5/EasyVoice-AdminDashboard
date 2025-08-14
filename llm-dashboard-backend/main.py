from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
import os
from datetime import datetime, timedelta
import logging
from dotenv import load_dotenv
import jwt
import bcrypt
from database import db_manager, get_db_session, DatabaseOperations

# Load environment variables from .env file
load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize FastAPI app
app = FastAPI(
    title="EasyVoice API",
    description="API for EasyVoice voice-to-text service with user management and analytics",
    version="1.0.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure this properly for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Environment variables
DATABASE_URL = os.getenv("DATABASE_URL")
API_KEY = os.getenv("API_KEY")
JWT_SECRET = os.getenv("JWT_SECRET", "llm-dashboard-jwt-secret-key-2024-secure-random-string-change-this")

# Validate required environment variables
if not API_KEY:
    raise ValueError("API_KEY environment variable is required")

# Database URL can be constructed from individual components if not provided
if not DATABASE_URL:
    db_host = os.getenv("DB_HOST", "localhost")
    db_port = os.getenv("DB_PORT", "3306")
    db_user = os.getenv("DB_USER", "root")
    db_password = os.getenv("DB_PASSWORD", "")
    db_name = os.getenv("DB_NAME", "llm_dashboard")

    if not all([db_host, db_port, db_user, db_name]):
        raise ValueError("Database configuration is incomplete. Provide DATABASE_URL or individual DB_* variables")

# Pydantic models
class UsageUpdate(BaseModel):
    user_id: str = Field(..., description="User ID")
    tokens_used: int = Field(..., ge=0, description="Number of tokens used")
    cost: Optional[float] = Field(None, ge=0, description="Cost in currency units (auto-calculated if not provided)")

class TokenUsageUpdate(BaseModel):
    user_id: str = Field(..., description="User ID")
    tokens_used: int = Field(..., ge=0, description="Number of tokens used")

class UsageResponse(BaseModel):
    tokens_used: int
    cost: float
    last_updated: Optional[datetime] = None

class SuccessResponse(BaseModel):
    status: str
    message: str

# Authentication models
class LoginRequest(BaseModel):
    email: str = Field(..., description="User email")
    password: str = Field(..., description="User password")

class LoginResponse(BaseModel):
    success: bool
    message: str
    token: Optional[str] = None
    userId: Optional[str] = None
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    source: Optional[str] = None
    plan: Optional[str] = None
    isAdmin: Optional[bool] = None
    isActive: Optional[bool] = None
    createdAt: Optional[str] = None
    tokensUsed: Optional[int] = None
    cost: Optional[float] = None
    weeklyTokens: Optional[int] = None
    weeklyLimit: Optional[int] = None

# User management models
class CreateUserRequest(BaseModel):
    name: str = Field(..., description="User name")
    email: str = Field(..., description="User email")
    phone: str = Field(..., description="User phone number")
    city: str = Field(..., description="User city")
    state: str = Field(..., description="User state")
    password: str = Field(..., min_length=6, description="User password")
    source: Optional[str] = Field(None, description="Source of user creation")

class CreateUserResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None

class ToggleUserStatusResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None

# Dependency for API key validation
async def verify_api_key(x_api_key: str = Header(...)):
    if x_api_key != API_KEY:
        raise HTTPException(
            status_code=401,
            detail="Invalid API key"
        )
    return x_api_key

# Dependency for JWT token verification
async def verify_jwt_token(authorization: str = Header(...)):
    try:
        if not authorization.startswith("Bearer "):
            raise HTTPException(
                status_code=401,
                detail="Invalid authorization header format"
            )

        token = authorization.split(" ")[1]
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])

        # Check if token is expired
        if datetime.utcnow() > datetime.fromtimestamp(payload.get("exp", 0)):
            raise HTTPException(
                status_code=401,
                detail="Token has expired"
            )

        return payload
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid token"
        )
    except Exception as e:
        raise HTTPException(
            status_code=401,
            detail="Token verification failed"
        )

# Database connection events
@app.on_event("startup")
async def startup_db_client():
    try:
        # Test database connection
        connection_ok = await db_manager.test_connection()
        if not connection_ok:
            raise Exception("Database connection test failed")

        # Create tables if they don't exist
        await db_manager.create_tables()

        logger.info("Successfully connected to MySQL database")
    except Exception as e:
        logger.error(f"Failed to connect to MySQL database: {e}")
        raise

@app.on_event("shutdown")
async def shutdown_db_client():
    await db_manager.close()
    logger.info("Database connections closed")

# Helper functions are now in DatabaseOperations class

# API Routes
@app.get("/", response_model=dict)
async def root():
    """Health check endpoint"""
    return {
        "message": "EasyVoice API",
        "status": "running",
        "version": "1.0.0"
    }

# Authentication endpoints
@app.post("/auth/login", response_model=LoginResponse)
async def login(login_data: LoginRequest, db: AsyncSession = Depends(get_db_session)):
    """
    Login endpoint for admin users
    """
    try:
        from sqlalchemy import select
        from models import User

        # Find user by email
        stmt = select(User).where(User.email == login_data.email)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            return LoginResponse(
                success=False,
                message="Invalid credentials"
            )

        # Check if user is admin (only admins can login)
        if not user.is_admin:
            return LoginResponse(
                success=False,
                message="Access denied. Admin access only."
            )

        # Check if user is active
        if not user.is_active:
            return LoginResponse(
                success=False,
                message="Account has been deactivated"
            )

        # Verify password
        try:
            password_valid = bcrypt.checkpw(login_data.password.encode('utf-8'), user.password_hash.encode('utf-8'))
            if not password_valid:
                return LoginResponse(
                    success=False,
                    message="Invalid credentials"
                )
        except Exception as e:
            logger.error(f"Password verification error: {e}")
            return LoginResponse(
                success=False,
                message="Invalid credentials"
            )

        # Generate JWT token
        token_payload = {
            "userId": str(user.id),
            "email": user.email,
            "name": user.name,
            "isAdmin": user.is_admin,
            "exp": datetime.utcnow() + timedelta(hours=24)
        }

        token = jwt.encode(token_payload, JWT_SECRET, algorithm="HS256")

        # Get user's token usage data
        tokensUsed = 0
        cost = 0.0
        weeklyTokens = 0
        weeklyLimit = 4000

        if not user.is_admin:  # Only get usage data for non-admin users
            try:
                from sqlalchemy import select
                from models import UserUsage

                # Get total usage
                usage_stmt = select(UserUsage).where(UserUsage.user_id == str(user.id))
                usage_result = await db.execute(usage_stmt)
                usage = usage_result.scalar_one_or_none()

                if usage:
                    tokensUsed = usage.tokens_used
                    cost = float(usage.cost)

                # Get weekly usage
                weeklyTokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, str(user.id))
            except Exception as e:
                logger.error(f"Error fetching usage data for user {user.id}: {e}")
                # Continue with default values

        return LoginResponse(
            success=True,
            message="Login successful",
            token=token,
            userId=str(user.id),
            name=user.name,
            email=user.email,
            phone=user.phone,
            city=user.city,
            state=user.state,
            source=user.source,
            plan=user.plan,
            isAdmin=user.is_admin,
            isActive=user.is_active,
            createdAt=user.created_at.isoformat() if user.created_at else None,
            tokensUsed=tokensUsed,
            cost=cost,
            weeklyTokens=weeklyTokens,
            weeklyLimit=weeklyLimit
        )

    except Exception as e:
        logger.error(f"Login error: {e}")
        return LoginResponse(
            success=False,
            message="Login failed. Please try again."
        )

@app.post("/auth/user-login", response_model=LoginResponse)
async def user_login(login_data: LoginRequest, db: AsyncSession = Depends(get_db_session)):
    """
    Login endpoint for regular users (non-admin)
    """
    try:
        from sqlalchemy import select
        from models import User

        # Find user by email
        stmt = select(User).where(User.email == login_data.email)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            return LoginResponse(
                success=False,
                message="Invalid credentials"
            )

        # Check if user is NOT admin (only regular users can login here)
        if user.is_admin:
            return LoginResponse(
                success=False,
                message="Admin users should use the admin login endpoint."
            )

        # Check if user is active
        if not user.is_active:
            return LoginResponse(
                success=False,
                message="Account has been deactivated. Please contact support."
            )

        # Verify password
        try:
            password_valid = bcrypt.checkpw(login_data.password.encode('utf-8'), user.password_hash.encode('utf-8'))
            if not password_valid:
                return LoginResponse(
                    success=False,
                    message="Invalid credentials"
                )
        except Exception as e:
            logger.error(f"User login password verification error: {e}")
            return LoginResponse(
                success=False,
                message="Invalid credentials"
            )

        # Generate JWT token
        token_payload = {
            "userId": str(user.id),
            "email": user.email,
            "name": user.name,
            "isAdmin": user.is_admin,
            "exp": datetime.utcnow() + timedelta(hours=24)
        }

        token = jwt.encode(token_payload, JWT_SECRET, algorithm="HS256")

        logger.info(f"User login successful: {user.email} (ID: {user.id})")

        # Get user's token usage data
        tokensUsed = 0
        cost = 0.0
        weeklyTokens = 0
        weeklyLimit = 4000

        if not user.is_admin:  # Only get usage data for non-admin users
            try:
                from sqlalchemy import select
                from models import UserUsage

                # Get total usage
                usage_stmt = select(UserUsage).where(UserUsage.user_id == str(user.id))
                usage_result = await db.execute(usage_stmt)
                usage = usage_result.scalar_one_or_none()

                if usage:
                    tokensUsed = usage.tokens_used
                    cost = float(usage.cost)

                # Get weekly usage
                weeklyTokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, str(user.id))
            except Exception as e:
                logger.error(f"Error fetching usage data for user {user.id}: {e}")
                # Continue with default values

        return LoginResponse(
            success=True,
            message="Login successful",
            token=token,
            userId=str(user.id),
            name=user.name,
            email=user.email,
            phone=user.phone,
            city=user.city,
            state=user.state,
            source=user.source,
            plan=user.plan,
            isAdmin=user.is_admin,
            isActive=user.is_active,
            createdAt=user.created_at.isoformat() if user.created_at else None,
            tokensUsed=tokensUsed,
            cost=cost,
            weeklyTokens=weeklyTokens,
            weeklyLimit=weeklyLimit
        )

    except Exception as e:
        logger.error(f"User login error: {e}")
        return LoginResponse(
            success=False,
            message="Login failed. Please try again."
        )

@app.post("/update-usage", response_model=SuccessResponse)
async def update_usage(
    usage_data: UsageUpdate,
    db: AsyncSession = Depends(get_db_session)
):
    """
    Update token usage for a user.
    Cost is automatically calculated: 1 token = ₹0.00587
    No authentication required.
    """
    try:
        # CRITICAL SECURITY CHECK: Verify user exists and is active
        from sqlalchemy import select
        from models import User

        user_stmt = select(User).where(User.id == int(usage_data.user_id))
        user_result = await db.execute(user_stmt)
        user = user_result.scalar_one_or_none()

        if not user:
            logger.warning(f"Token request rejected: User {usage_data.user_id} not found")
            return SuccessResponse(
                status="error",
                message="User not found. Cannot process token request."
            )

        if not user.is_active:
            logger.warning(f"Token request rejected: User {usage_data.user_id} is DEACTIVATED")
            return SuccessResponse(
                status="error",
                message="Account is deactivated. Cannot use the service. Please contact support."
            )

        if user.is_admin:
            logger.warning(f"Token request rejected: User {usage_data.user_id} is admin")
            return SuccessResponse(
                status="error",
                message="Admin accounts cannot consume tokens."
            )

        # Check weekly usage limit
        current_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, usage_data.user_id)
        new_total = current_tokens + usage_data.tokens_used

        WEEKLY_LIMIT = 4000
        if new_total > WEEKLY_LIMIT:
            remaining_tokens = max(0, WEEKLY_LIMIT - current_tokens)
            logger.warning(
                f"Token request rejected for user {usage_data.user_id}: "
                f"Requested {usage_data.tokens_used}, current: {current_tokens}, "
                f"limit: {WEEKLY_LIMIT}, remaining: {remaining_tokens}"
            )

            return SuccessResponse(
                status="error",
                message=f"Weekly limit exceeded! You have {remaining_tokens} tokens remaining this week. "
                       f"Limit resets on {week_end.strftime('%Y-%m-%d') if week_end else 'next week'}."
            )

        # Calculate cost automatically if not provided
        TOKEN_COST_PER_UNIT = 0.00587
        calculated_cost = usage_data.cost if usage_data.cost is not None else usage_data.tokens_used * TOKEN_COST_PER_UNIT

        # Update the usage in database
        updated_usage = await DatabaseOperations.create_or_update_user_usage(
            db,
            usage_data.user_id,
            usage_data.tokens_used,
            calculated_cost
        )

        # Check for high usage users and auto-deactivate if needed
        await DatabaseOperations.check_and_deactivate_high_usage_users(db)

        logger.info(
            f"Updated usage for user {usage_data.user_id}: "
            f"+{usage_data.tokens_used} tokens, +₹{calculated_cost:.4f}. "
            f"Weekly total: {new_total}/{WEEKLY_LIMIT}"
        )

        return SuccessResponse(
            status="success",
            message=f"Added {usage_data.tokens_used} tokens for user {usage_data.user_id}. "
                   f"Weekly usage: {new_total}/{WEEKLY_LIMIT} tokens."
        )

    except Exception as e:
        logger.error(f"Error updating usage: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while updating usage"
        )

@app.post("/update-tokens", response_model=SuccessResponse)
async def update_tokens_only(
    token_data: TokenUsageUpdate,
    db: AsyncSession = Depends(get_db_session)
):
    """
    Update token usage for a user (simplified endpoint).
    Cost is automatically calculated: 1 token = ₹0.00587
    Weekly limit: 4000 tokens per week from join date
    No authentication required.
    """
    try:
        # First check if user exists and is active
        from sqlalchemy import select
        from models import User

        user_stmt = select(User).where(User.id == int(token_data.user_id))
        user_result = await db.execute(user_stmt)
        user = user_result.scalar_one_or_none()

        if not user:
            logger.warning(f"Token request rejected: User {token_data.user_id} not found")
            return SuccessResponse(
                status="error",
                message="User not found. Cannot process token request."
            )

        if not user.is_active:
            logger.warning(f"Token request rejected: User {token_data.user_id} is deactivated")
            return SuccessResponse(
                status="error",
                message="Account is deactivated. Cannot use the service. Please contact support."
            )

        if user.is_admin:
            logger.warning(f"Token request rejected: User {token_data.user_id} is admin")
            return SuccessResponse(
                status="error",
                message="Admin accounts cannot consume tokens."
            )

        # Check user's current weekly usage and week boundaries
        current_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, token_data.user_id)

        # Calculate new total after adding requested tokens
        new_total = current_tokens + token_data.tokens_used

        # Check if new total would exceed weekly limit
        WEEKLY_LIMIT = 4000
        if new_total > WEEKLY_LIMIT:
            remaining_tokens = max(0, WEEKLY_LIMIT - current_tokens)
            logger.warning(
                f"Token request rejected for user {token_data.user_id}: "
                f"Requested {token_data.tokens_used}, current: {current_tokens}, "
                f"limit: {WEEKLY_LIMIT}, remaining: {remaining_tokens}"
            )

            return SuccessResponse(
                status="error",
                message=f"Weekly limit exceeded! You have {remaining_tokens} tokens remaining this week. "
                       f"Limit resets on {week_end.strftime('%Y-%m-%d') if week_end else 'next week'}."
            )

        # Calculate cost automatically
        # 1 token = ₹0.00587
        TOKEN_COST_PER_UNIT = 0.00587
        calculated_cost = token_data.tokens_used * TOKEN_COST_PER_UNIT

        # Update the usage in database
        updated_usage = await DatabaseOperations.create_or_update_user_usage(
            db,
            token_data.user_id,
            token_data.tokens_used,
            calculated_cost
        )

        # Check for high usage users and auto-deactivate if needed
        await DatabaseOperations.check_and_deactivate_high_usage_users(db)

        logger.info(
            f"Updated tokens for user {token_data.user_id}: "
            f"+{token_data.tokens_used} tokens, +₹{calculated_cost:.4f} (auto-calculated). "
            f"Weekly total: {new_total}/{WEEKLY_LIMIT}"
        )

        return SuccessResponse(
            status="success",
            message=f"Added {token_data.tokens_used} tokens for user {token_data.user_id}. "
                   f"Cost: ₹{calculated_cost:.4f}. Weekly usage: {new_total}/{WEEKLY_LIMIT} tokens."
        )

    except Exception as e:
        logger.error(f"Error updating tokens for user {token_data.user_id}: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while updating tokens"
        )

@app.get("/usage/{user_id}", response_model=UsageResponse)
async def get_usage(user_id: str, db: AsyncSession = Depends(get_db_session)):
    """
    Get current token usage and cost for a user.
    No authentication required for read operations.
    """
    try:
        user_usage = await DatabaseOperations.get_user_usage(db, user_id)

        if user_usage:
            return UsageResponse(
                tokens_used=user_usage.tokens_used,
                cost=float(user_usage.cost),
                last_updated=user_usage.last_updated
            )
        else:
            # Return default values for non-existent user
            return UsageResponse(
                tokens_used=0,
                cost=0.0,
                last_updated=None
            )

    except Exception as e:
        logger.error(f"Error fetching usage for user {user_id}: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while fetching usage"
        )

@app.get("/user-plan/{user_id}")
async def get_user_plan(user_id: str, db: AsyncSession = Depends(get_db_session)):
    """
    Get user's current plan information including token usage.
    No authentication required for read operations.
    """
    try:
        from sqlalchemy import select
        from models import User, UserUsage

        # Find user by ID
        stmt = select(User).where(User.id == user_id)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            raise HTTPException(
                status_code=404,
                detail="User not found"
            )

        # Get user's token usage data
        tokensUsed = 0
        cost = 0.0
        weeklyTokens = 0
        weeklyLimit = 4000

        if not user.is_admin:  # Only get usage data for non-admin users
            try:
                # Get total usage
                usage_stmt = select(UserUsage).where(UserUsage.user_id == str(user.id))
                usage_result = await db.execute(usage_stmt)
                usage = usage_result.scalar_one_or_none()

                if usage:
                    tokensUsed = usage.tokens_used
                    cost = float(usage.cost)

                # Get weekly usage
                weeklyTokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, str(user.id))
            except Exception as e:
                logger.error(f"Error fetching usage data for user {user.id}: {e}")
                # Continue with default values

        return {
            "user_id": user_id,
            "plan": user.plan,
            "name": user.name,
            "email": user.email,
            "is_active": user.is_active,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "tokensUsed": tokensUsed,
            "cost": cost,
            "weeklyTokens": weeklyTokens,
            "weeklyLimit": weeklyLimit
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching plan for user {user_id}: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while fetching user plan"
        )

@app.post("/send-notification")
async def send_notification_to_all_users(db: AsyncSession = Depends(get_db_session)):
    """
    Send notification to all active users.
    No authentication required for now.
    """
    try:
        from sqlalchemy import select
        from models import User

        # Get all active users
        stmt = select(User).where(User.is_active == True, User.is_admin == False)
        result = await db.execute(stmt)
        users = result.scalars().all()

        if not users:
            return {
                "success": False,
                "message": "No active users found to send notifications"
            }

        # Dummy notification content
        notification_content = {
            "title": "🚀 Upgrade to Premium Plans!",
            "message": "Unlock advanced features with our Pro and Advanced plans. Get more minutes, better accuracy, and priority support!",
            "action_text": "View Plans",
            "action_url": "/plans",
            "type": "promotion"
        }

        # In a real implementation, you would:
        # 1. Store notifications in database
        # 2. Send push notifications
        # 3. Send emails
        # 4. Use notification service (Firebase, etc.)

        # For now, we'll just simulate sending notifications
        sent_count = 0
        failed_count = 0

        for user in users:
            try:
                # Simulate notification sending
                # In real implementation, call notification service here
                logger.info(f"Notification sent to user {user.name} ({user.email})")
                sent_count += 1
            except Exception as e:
                logger.error(f"Failed to send notification to user {user.id}: {e}")
                failed_count += 1

        return {
            "success": True,
            "message": f"Notifications sent successfully to {sent_count} users",
            "details": {
                "total_users": len(users),
                "sent_successfully": sent_count,
                "failed": failed_count,
                "notification": notification_content
            }
        }

    except Exception as e:
        logger.error(f"Error sending notifications: {e}")
        return {
            "success": False,
            "message": f"Failed to send notifications: {str(e)}"
        }

@app.get("/plans")
async def get_available_plans():
    """
    Get all available subscription plans.
    No authentication required.
    """
    try:
        plans = {
            "success": True,
            "plans": [
                {
                    "id": "free",
                    "name": "Free Plan",
                    "base_price": 0,
                    "currency": "₹",
                    "usage_charge": 0.50,
                    "included_minutes": 75,
                    "billing_period": "monthly",
                    "features": [
                        "Real-time transcription",
                        "Basic text translation",
                        "Email support (48-hour response time)"
                    ],
                    "best_for": "First-time users & light personal usage",
                    "description": "₹0 (one-time signup)",
                    "usage_description": "₹0.50 per minute after 75 free minutes/month",
                    "support": "Email support (48-hour response time)",
                    "popular": False
                },
                {
                    "id": "pro",
                    "name": "Pro Plan",
                    "base_price": 499,
                    "currency": "₹",
                    "usage_charge": 0.40,
                    "included_minutes": 500,
                    "billing_period": "monthly",
                    "features": [
                        "All Free plan features plus:",
                        "Voice-to-voice translation",
                        "Improved AI accuracy",
                        "Priority API access",
                        "Priority email & chat support (6 hours)"
                    ],
                    "best_for": "Freelancers, professionals, and small businesses",
                    "description": "₹499 (minimum recharge)",
                    "usage_description": "₹0.40 per minute",
                    "support": "Priority email & chat support (6 hours)",
                    "popular": True
                },
                {
                    "id": "advanced",
                    "name": "Advanced Plan",
                    "base_price": 1499,
                    "currency": "₹",
                    "usage_charge": 0.25,
                    "included_minutes": 2000,
                    "billing_period": "monthly",
                    "features": [
                        "All Pro plan features plus:",
                        "Custom voice cloning",
                        "Private AI model fine-tuning",
                        "Dedicated account manager",
                        "99.9% SLA uptime guarantee",
                        "CRM/third-party integrations"
                    ],
                    "best_for": "Enterprises & high-volume users",
                    "description": "₹1,499 (minimum recharge)",
                    "usage_description": "₹0.25 per minute",
                    "support": "Dedicated account manager",
                    "popular": False
                }
            ],
            "comparison": {
                "free_minutes": {
                    "free": 75,
                    "pro": 500,
                    "advanced": 2000
                },
                "per_minute_cost": {
                    "free": 0.50,
                    "pro": 0.40,
                    "advanced": 0.25
                },
                "support_response": {
                    "free": "48 hours",
                    "pro": "6 hours",
                    "advanced": "Dedicated manager"
                }
            }
        }

        return plans

    except Exception as e:
        logger.error(f"Error fetching plans: {e}")
        return {
            "success": False,
            "message": f"Failed to fetch plans: {str(e)}"
        }

@app.get("/health")
async def health_check():
    """Health check endpoint for monitoring"""
    try:
        # Test database connection
        connection_ok = await db_manager.test_connection()
        if connection_ok:
            return {
                "status": "healthy",
                "database": "connected",
                "database_type": "MySQL",
                "timestamp": datetime.utcnow()
            }
        else:
            raise Exception("Database connection test failed")
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(
            status_code=503,
            detail="Service unavailable - database connection failed"
        )

@app.get("/debug/users")
async def debug_users(db: AsyncSession = Depends(get_db_session)):
    """Debug endpoint to check users in database"""
    try:
        from sqlalchemy import select, text
        from models import User, UserUsage

        # Count total users
        user_count_result = await db.execute(text("SELECT COUNT(*) FROM users"))
        user_count = user_count_result.scalar()

        # Count non-admin users
        regular_user_count_result = await db.execute(text("SELECT COUNT(*) FROM users WHERE is_admin = FALSE"))
        regular_user_count = regular_user_count_result.scalar()

        # Count total usage records
        usage_count_result = await db.execute(text("SELECT COUNT(*) FROM user_usage"))
        usage_count = usage_count_result.scalar()

        # Get total tokens and cost
        total_tokens_result = await db.execute(text("SELECT COALESCE(SUM(tokens_used), 0) FROM user_usage"))
        total_tokens = total_tokens_result.scalar()

        total_cost_result = await db.execute(text("SELECT COALESCE(SUM(cost), 0) FROM user_usage"))
        total_cost = total_cost_result.scalar()

        # Get sample users
        users_stmt = select(User).limit(5)
        users_result = await db.execute(users_stmt)
        users = users_result.scalars().all()

        sample_users = []
        for user in users:
            sample_users.append({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "is_admin": user.is_admin,
                "is_active": user.is_active
            })

        # Get sample usage records
        usage_stmt = select(UserUsage).limit(5)
        usage_result = await db.execute(usage_stmt)
        usage_records = usage_result.scalars().all()

        sample_usage = []
        for usage in usage_records:
            sample_usage.append({
                "id": usage.id,
                "user_id": usage.user_id,
                "tokens_used": usage.tokens_used,
                "cost": float(usage.cost),
                "last_updated": usage.last_updated.isoformat() if usage.last_updated else None
            })

        return {
            "total_users": user_count,
            "regular_users": regular_user_count,
            "total_usage_records": usage_count,
            "total_tokens": total_tokens,
            "total_cost": float(total_cost),
            "sample_users": sample_users,
            "sample_usage": sample_usage
        }

    except Exception as e:
        logger.error(f"Debug users failed: {e}")
        return {
            "error": str(e),
            "total_users": 0,
            "total_usage_records": 0,
            "sample_users": []
        }

@app.get("/debug/tables")
async def debug_tables(db: AsyncSession = Depends(get_db_session)):
    """Debug endpoint to check if tables exist"""
    try:
        from sqlalchemy import text

        # Check if tables exist
        tables_result = await db.execute(text("SHOW TABLES"))
        tables = [row[0] for row in tables_result.fetchall()]

        # Check table structures
        table_info = {}
        for table in tables:
            try:
                desc_result = await db.execute(text(f"DESCRIBE {table}"))
                table_info[table] = [{"field": row[0], "type": row[1]} for row in desc_result.fetchall()]
            except Exception as e:
                table_info[table] = f"Error: {str(e)}"

        return {
            "tables": tables,
            "table_info": table_info
        }

    except Exception as e:
        logger.error(f"Debug tables failed: {e}")
        return {
            "error": str(e),
            "tables": []
        }

@app.get("/test-analytics")
async def test_analytics(db: AsyncSession = Depends(get_db_session)):
    """Test analytics endpoint without authentication"""
    try:
        analytics = await DatabaseOperations.get_analytics_data(db)
        return {
            "success": True,
            "analytics": analytics
        }
    except Exception as e:
        logger.error(f"Test analytics failed: {e}")
        return {
            "success": False,
            "error": str(e),
            "analytics": {
                "overallStats": {
                    "totalUsers": 0,
                    "regularUsers": 0,
                    "totalTokens": 0,
                    "totalCost": 0.0,
                    "totalSessions": 0,
                    "avgSessionDuration": 0.0
                },
                "tokensOverTime": [],
                "costPerUser": [],
                "monthlyRevenue": [],
                "usersByState": [],
                "revenueByState": []
            }
        }

@app.post("/admin/check-deactivation")
async def manual_deactivation_check(
    api_key: str = Depends(verify_api_key),
    db: AsyncSession = Depends(get_db_session)
):
    """Manually trigger deactivation check for high usage users (4000 tokens/week)"""
    try:
        deactivated_count = await DatabaseOperations.check_and_deactivate_high_usage_users(db)
        return {
            "success": True,
            "message": f"Weekly usage check completed. Users processed for 4000 tokens/week limit.",
            "deactivated_count": deactivated_count
        }
    except Exception as e:
        logger.error(f"Manual deactivation check failed: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error during deactivation check"
        )

@app.get("/debug/weekly-usage/{user_id}")
async def debug_weekly_usage(
    user_id: str,
    db: AsyncSession = Depends(get_db_session)
):
    """Debug endpoint to check user's weekly usage"""
    try:
        weekly_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, user_id)
        return {
            "user_id": user_id,
            "weekly_tokens": weekly_tokens,
            "week_start": week_start.isoformat() if week_start else None,
            "week_end": week_end.isoformat() if week_end else None,
            "limit": 4000,
            "remaining": max(0, 4000 - weekly_tokens),
            "over_limit": weekly_tokens >= 4000,
            "can_use_service": weekly_tokens < 4000
        }
    except Exception as e:
        logger.error(f"Debug weekly usage failed: {e}")
        return {
            "error": str(e),
            "user_id": user_id,
            "weekly_tokens": 0
        }

@app.get("/check-user-status/{user_id}")
async def check_user_status(
    user_id: str,
    api_key: str = Depends(verify_api_key),
    db: AsyncSession = Depends(get_db_session)
):
    """Check if user can use the service (for external tools)"""
    try:
        # Get user info
        from sqlalchemy import select
        from models import User

        user_stmt = select(User).where(User.id == int(user_id))
        user_result = await db.execute(user_stmt)
        user = user_result.scalar_one_or_none()

        if not user:
            return {
                "can_use_service": False,
                "reason": "User not found",
                "user_id": user_id
            }

        if not user.is_active:
            return {
                "can_use_service": False,
                "reason": "User account is deactivated. Cannot use the service.",
                "user_id": user_id,
                "is_active": False
            }

        if user.is_admin:
            return {
                "can_use_service": False,
                "reason": "Admin accounts cannot consume tokens",
                "user_id": user_id,
                "is_admin": True
            }

        # Check weekly usage
        weekly_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, user_id)

        if weekly_tokens >= 4000:
            return {
                "can_use_service": False,
                "reason": f"Weekly limit exceeded ({weekly_tokens}/4000 tokens)",
                "user_id": user_id,
                "weekly_tokens": weekly_tokens,
                "limit": 4000,
                "week_resets": week_end.isoformat() if week_end else None
            }

        return {
            "can_use_service": True,
            "reason": "User can use service",
            "user_id": user_id,
            "weekly_tokens": weekly_tokens,
            "remaining_tokens": 4000 - weekly_tokens,
            "limit": 4000
        }

    except Exception as e:
        logger.error(f"Check user status failed: {e}")
        return {
            "can_use_service": False,
            "reason": f"Error checking status: {str(e)}",
            "user_id": user_id
        }

@app.get("/debug/security-test/{user_id}")
async def debug_security_test(
    user_id: str,
    db: AsyncSession = Depends(get_db_session)
):
    """Debug endpoint to test all security measures for a user"""
    try:
        from sqlalchemy import select
        from models import User

        # Get user info
        user_stmt = select(User).where(User.id == int(user_id))
        user_result = await db.execute(user_stmt)
        user = user_result.scalar_one_or_none()

        if not user:
            return {
                "user_id": user_id,
                "exists": False,
                "can_receive_tokens": False,
                "reason": "User not found"
            }

        # Get weekly usage
        weekly_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, user_id)

        # Check all conditions
        checks = {
            "user_exists": True,
            "is_active": user.is_active,
            "is_not_admin": not user.is_admin,
            "under_weekly_limit": weekly_tokens < 4000,
            "weekly_tokens": weekly_tokens,
            "weekly_limit": 4000,
            "remaining_tokens": max(0, 4000 - weekly_tokens)
        }

        # Overall decision
        can_receive_tokens = (
            checks["user_exists"] and
            checks["is_active"] and
            checks["is_not_admin"] and
            checks["under_weekly_limit"]
        )

        return {
            "user_id": user_id,
            "user_name": user.name,
            "user_email": user.email,
            "can_receive_tokens": can_receive_tokens,
            "security_checks": checks,
            "week_info": {
                "week_start": week_start.isoformat() if week_start else None,
                "week_end": week_end.isoformat() if week_end else None
            }
        }

    except Exception as e:
        logger.error(f"Security test failed: {e}")
        return {
            "user_id": user_id,
            "error": str(e),
            "can_receive_tokens": False
        }

@app.post("/test-token-security/{user_id}")
async def test_token_security(
    user_id: str,
    tokens_to_add: int = 100,
    api_key: str = Depends(verify_api_key),
    db: AsyncSession = Depends(get_db_session)
):
    """Test endpoint to verify token security for a specific user"""
    try:
        from sqlalchemy import select
        from models import User

        # Get user info
        user_stmt = select(User).where(User.id == int(user_id))
        user_result = await db.execute(user_stmt)
        user = user_result.scalar_one_or_none()

        if not user:
            return {
                "user_id": user_id,
                "test_result": "BLOCKED",
                "reason": "User not found",
                "would_accept_tokens": False
            }

        if not user.is_active:
            return {
                "user_id": user_id,
                "user_name": user.name,
                "user_email": user.email,
                "test_result": "BLOCKED",
                "reason": "User is deactivated",
                "would_accept_tokens": False,
                "is_active": user.is_active
            }

        if user.is_admin:
            return {
                "user_id": user_id,
                "user_name": user.name,
                "test_result": "BLOCKED",
                "reason": "User is admin",
                "would_accept_tokens": False,
                "is_admin": user.is_admin
            }

        # Check weekly usage
        weekly_tokens, week_start, week_end = await DatabaseOperations.get_user_weekly_usage(db, user_id)

        if weekly_tokens + tokens_to_add > 4000:
            return {
                "user_id": user_id,
                "user_name": user.name,
                "test_result": "BLOCKED",
                "reason": f"Would exceed weekly limit ({weekly_tokens + tokens_to_add}/4000)",
                "would_accept_tokens": False,
                "current_tokens": weekly_tokens,
                "requested_tokens": tokens_to_add,
                "limit": 4000
            }

        return {
            "user_id": user_id,
            "user_name": user.name,
            "test_result": "ALLOWED",
            "reason": "All security checks passed",
            "would_accept_tokens": True,
            "current_tokens": weekly_tokens,
            "requested_tokens": tokens_to_add,
            "new_total": weekly_tokens + tokens_to_add,
            "limit": 4000
        }

    except Exception as e:
        logger.error(f"Token security test failed: {e}")
        return {
            "user_id": user_id,
            "test_result": "ERROR",
            "error": str(e),
            "would_accept_tokens": False
        }

# Additional endpoints for admin dashboard compatibility
@app.get("/api/admin/users")
async def get_all_users(db: AsyncSession = Depends(get_db_session)):
    """Get all users for admin dashboard"""
    try:
        users = await DatabaseOperations.get_all_users(db)
        return {
            "success": True,
            "users": users
        }
    except Exception as e:
        logger.error(f"Error fetching users: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while fetching users"
        )

@app.get("/api/admin/analytics")
async def get_analytics(db: AsyncSession = Depends(get_db_session)):
    """Get analytics data for admin dashboard"""
    try:
        analytics = await DatabaseOperations.get_analytics_data(db)
        return {
            "success": True,
            "analytics": analytics
        }
    except Exception as e:
        logger.error(f"Error fetching analytics: {e}")
        raise HTTPException(
            status_code=500,
            detail="Internal server error while fetching analytics"
        )

@app.post("/api/admin/users", response_model=CreateUserResponse)
async def create_user(
    user_data: CreateUserRequest,
    source: Optional[str] = None,
    db: AsyncSession = Depends(get_db_session)
):
    """Create a new user (no authentication required)"""
    try:

        from sqlalchemy import select
        from models import User
        
        # Check if email already exists
        stmt = select(User).where(User.email == user_data.email)
        result = await db.execute(stmt)
        existing_user = result.scalar_one_or_none()

        if existing_user:
            return CreateUserResponse(
                success=False,
                message="Email already exists"
            )

        # Hash password
        password_hash = bcrypt.hashpw(user_data.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

        # Determine source - use URL parameter if provided, otherwise use request body, otherwise default
        user_source = source or user_data.source or "admin created"

        # Create new user
        new_user = User(
            name=user_data.name,
            email=user_data.email,
            phone=user_data.phone,
            city=user_data.city,
            state=user_data.state,
            source=user_source,
            plan="free",
            password_hash=password_hash,
            is_admin=False,
            is_active=True
        )

        db.add(new_user)
        await db.commit()  # Commit the transaction
        await db.refresh(new_user)  # Refresh to get the ID and timestamps

        return CreateUserResponse(
            success=True,
            message="User created successfully",
            user={
                "id": new_user.id,
                "name": new_user.name,
                "email": new_user.email,
                "phone": new_user.phone,
                "city": new_user.city,
                "state": new_user.state,
                "source": new_user.source,
                "is_active": new_user.is_active,
                "created_at": new_user.created_at.isoformat() if new_user.created_at else None
            }
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating user: {e}")
        await db.rollback()  # Rollback on error
        return CreateUserResponse(
            success=False,
            message=f"Failed to create user: {str(e)}"
        )

@app.post("/api/users", response_model=CreateUserResponse)
async def create_user_public(
    user_data: CreateUserRequest,
    source: Optional[str] = None,
    db: AsyncSession = Depends(get_db_session)
):
    """Create a new user (public endpoint, no authentication required)"""
    try:
        from sqlalchemy import select
        from models import User

        # Check if email already exists
        stmt = select(User).where(User.email == user_data.email)
        result = await db.execute(stmt)
        existing_user = result.scalar_one_or_none()

        if existing_user:
            return CreateUserResponse(
                success=False,
                message="Email already exists"
            )

        # Hash password
        password_hash = bcrypt.hashpw(user_data.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

        # Determine source - use URL parameter if provided, otherwise use request body, otherwise default
        user_source = source or user_data.source or "admin created"

        # Create new user
        new_user = User(
            name=user_data.name,
            email=user_data.email,
            phone=user_data.phone,
            city=user_data.city,
            state=user_data.state,
            source=user_source,
            plan="free",
            password_hash=password_hash,
            is_active=True,
            is_admin=False  # Regular users are not admin by default
        )

        db.add(new_user)
        await db.commit()  # Commit the transaction
        await db.refresh(new_user)  # Refresh to get the ID and timestamps

        return CreateUserResponse(
            success=True,
            message="User created successfully",
            user={
                "id": new_user.id,
                "name": new_user.name,
                "email": new_user.email,
                "phone": new_user.phone,
                "city": new_user.city,
                "state": new_user.state,
                "source": new_user.source,
                "is_active": new_user.is_active,
                "created_at": new_user.created_at.isoformat() if new_user.created_at else None
            }
        )

    except Exception as e:
        logger.error(f"Error creating user: {e}")
        await db.rollback()  # Rollback on error
        return CreateUserResponse(
            success=False,
            message=f"Failed to create user: {str(e)}"
        )

@app.patch("/api/admin/users/{user_id}/toggle-status", response_model=ToggleUserStatusResponse)
async def toggle_user_status(
    user_id: int,
    token_payload: dict = Depends(verify_jwt_token),
    db: AsyncSession = Depends(get_db_session)
):
    """Toggle user active status (admin only)"""
    try:
        # Verify admin access
        if not token_payload.get("isAdmin"):
            raise HTTPException(
                status_code=403,
                detail="Admin access required"
            )

        from sqlalchemy import select
        from models import User

        # Find user by ID
        stmt = select(User).where(User.id == user_id)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            return ToggleUserStatusResponse(
                success=False,
                message="User not found"
            )

        # Prevent deactivating admin users
        if user.is_admin:
            return ToggleUserStatusResponse(
                success=False,
                message="Cannot deactivate admin users"
            )

        # Toggle active status
        user.is_active = not user.is_active
        await db.commit()  # Commit the transaction

        return ToggleUserStatusResponse(
            success=True,
            message=f"User {'activated' if user.is_active else 'deactivated'} successfully",
            user={
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "is_active": user.is_active
            }
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error toggling user status: {e}")
        return ToggleUserStatusResponse(
            success=False,
            message="Failed to update user status"
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )

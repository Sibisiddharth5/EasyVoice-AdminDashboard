"""
SQLAlchemy models for the Token Usage Tracking API
"""

from sqlalchemy import Column, Integer, String, DECIMAL, TIMESTAMP, Boolean, ForeignKey, Index
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from datetime import datetime
from typing import Optional

Base = declarative_base()

class UserUsage(Base):
    """
    Model for tracking user token usage and costs
    """
    __tablename__ = "user_usage"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(255), unique=True, nullable=False, index=True)
    tokens_used = Column(Integer, nullable=False, default=0)
    cost = Column(DECIMAL(12, 8), nullable=False, default=0.00000000)
    created_at = Column(TIMESTAMP, default=func.current_timestamp())
    last_updated = Column(
        TIMESTAMP, 
        default=func.current_timestamp(),
        onupdate=func.current_timestamp()
    )
    
    # Relationships
    sessions = relationship("UserSession", back_populates="usage", cascade="all, delete-orphan")
    
    # Indexes
    __table_args__ = (
        Index('idx_user_id', 'user_id'),
        Index('idx_last_updated', 'last_updated'),
        Index('idx_created_at', 'created_at'),
    )
    
    def __repr__(self):
        return f"<UserUsage(user_id='{self.user_id}', tokens={self.tokens_used}, cost={self.cost})>"
    
    def to_dict(self):
        """Convert to dictionary for API responses"""
        return {
            "id": self.id,
            "user_id": self.user_id,
            "tokens_used": self.tokens_used,
            "cost": float(self.cost),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_updated": self.last_updated.isoformat() if self.last_updated else None
        }

class User(Base):
    """
    Model for user management (admin dashboard compatibility)
    """
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    phone = Column(String(50))
    city = Column(String(100))
    state = Column(String(100), index=True)
    password_hash = Column(String(255), nullable=False)
    source = Column(String(255), default="admin created", nullable=False)
    plan = Column(String(50), default="free", nullable=False)
    is_active = Column(Boolean, default=True, index=True)
    is_admin = Column(Boolean, default=False, index=True)
    created_at = Column(TIMESTAMP, default=func.current_timestamp())
    last_updated = Column(
        TIMESTAMP,
        default=func.current_timestamp(),
        onupdate=func.current_timestamp()
    )
    
    def __repr__(self):
        return f"<User(email='{self.email}', name='{self.name}', admin={self.is_admin})>"
    
    def to_dict(self, include_sensitive=False):
        """Convert to dictionary for API responses"""
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "city": self.city,
            "state": self.state,
            "source": self.source,
            "plan": self.plan,
            "is_active": self.is_active,
            "is_admin": self.is_admin,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_updated": self.last_updated.isoformat() if self.last_updated else None
        }
        
        if include_sensitive:
            data["password_hash"] = self.password_hash
            
        return data

class UserSession(Base):
    """
    Model for tracking user sessions
    """
    __tablename__ = "user_sessions"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(255), ForeignKey('user_usage.user_id', ondelete='CASCADE'), nullable=False, index=True)
    session_start = Column(TIMESTAMP, default=func.current_timestamp(), index=True)
    session_end = Column(TIMESTAMP, nullable=True, index=True)
    duration_minutes = Column(Integer, default=0)
    tokens_used_in_session = Column(Integer, default=0)
    cost_in_session = Column(DECIMAL(12, 8), default=0.00000000)
    
    # Relationships
    usage = relationship("UserUsage", back_populates="sessions")
    
    def __repr__(self):
        return f"<UserSession(user_id='{self.user_id}', start='{self.session_start}')>"
    
    def to_dict(self):
        """Convert to dictionary for API responses"""
        return {
            "id": self.id,
            "user_id": self.user_id,
            "session_start": self.session_start.isoformat() if self.session_start else None,
            "session_end": self.session_end.isoformat() if self.session_end else None,
            "duration_minutes": self.duration_minutes,
            "tokens_used_in_session": self.tokens_used_in_session,
            "cost_in_session": float(self.cost_in_session)
        }

# Analytics Views (for dashboard compatibility)
class AnalyticsView:
    """
    Helper class for analytics queries
    """
    
    @staticmethod
    def get_overall_stats_query():
        """SQL query for overall statistics"""
        return """
        SELECT
            (SELECT COUNT(*) FROM users WHERE is_admin = FALSE) as total_users,
            (SELECT COUNT(*) FROM users WHERE is_admin = FALSE) as regular_users,
            COALESCE(SUM(uu.tokens_used), 0) as total_tokens,
            COALESCE(SUM(uu.cost), 0) as total_cost,
            COUNT(DISTINCT us.id) as total_sessions,
            COALESCE(AVG(us.duration_minutes), 0) as avg_session_duration
        FROM user_usage uu
        LEFT JOIN user_sessions us ON uu.user_id = us.user_id
        """
    
    @staticmethod
    def get_tokens_over_time_query():
        """SQL query for tokens over time chart"""
        return """
        SELECT 
            YEAR(last_updated) as year,
            MONTH(last_updated) as month,
            SUM(tokens_used) as total_tokens,
            COUNT(DISTINCT user_id) as active_users
        FROM user_usage 
        WHERE last_updated >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
        GROUP BY YEAR(last_updated), MONTH(last_updated)
        ORDER BY year DESC, month DESC
        """
    
    @staticmethod
    def get_cost_per_user_query():
        """SQL query for cost per user chart"""
        return """
        SELECT 
            uu.user_id as user_name,
            uu.tokens_used,
            uu.cost as total_cost,
            uu.last_updated
        FROM user_usage uu
        WHERE uu.cost > 0
        ORDER BY uu.cost DESC
        LIMIT 20
        """
    
    @staticmethod
    def get_monthly_revenue_query():
        """SQL query for monthly revenue chart"""
        return """
        SELECT
            YEAR(last_updated) as year,
            MONTH(last_updated) as month,
            SUM(cost) as total_revenue,
            COUNT(DISTINCT user_id) as paying_users
        FROM user_usage
        WHERE cost > 0 AND last_updated >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
        GROUP BY YEAR(last_updated), MONTH(last_updated)
        ORDER BY year DESC, month DESC
        """

    @staticmethod
    def get_users_by_state_query():
        """SQL query for users by state chart"""
        return """
        SELECT
            u.state,
            COUNT(*) as user_count,
            COUNT(CASE WHEN u.is_active = TRUE THEN 1 END) as active_users,
            COALESCE(SUM(uu.tokens_used), 0) as total_tokens,
            COALESCE(SUM(uu.cost), 0) as total_cost
        FROM users u
        LEFT JOIN user_usage uu ON CAST(u.id AS CHAR) = uu.user_id
        WHERE u.state IS NOT NULL AND u.state != '' AND u.is_admin = FALSE
        GROUP BY u.state
        ORDER BY user_count DESC
        LIMIT 20
        """

    @staticmethod
    def get_revenue_by_state_query():
        """SQL query for revenue by state chart"""
        return """
        SELECT
            u.state,
            COALESCE(SUM(uu.cost), 0) as total_revenue,
            COUNT(DISTINCT uu.user_id) as paying_users,
            COALESCE(AVG(uu.cost), 0) as avg_revenue_per_user
        FROM users u
        LEFT JOIN user_usage uu ON CAST(u.id AS CHAR) = uu.user_id
        WHERE u.state IS NOT NULL AND u.state != '' AND u.is_admin = FALSE AND uu.cost > 0
        GROUP BY u.state
        HAVING total_revenue > 0
        ORDER BY total_revenue DESC
        LIMIT 15
        """

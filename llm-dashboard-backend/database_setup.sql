-- Database setup for Token Usage Tracking API
-- Run this in phpMyAdmin or MySQL command line

-- Create database (if not exists)
CREATE DATABASE IF NOT EXISTS llm_dashboard 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

-- Use the database
USE llm_dashboard;

-- Create user_usage table
CREATE TABLE IF NOT EXISTS user_usage (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL UNIQUE,
    tokens_used INT NOT NULL DEFAULT 0,
    cost DECIMAL(12, 8) NOT NULL DEFAULT 0.00000000,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Indexes for better performance
    INDEX idx_user_id (user_id),
    INDEX idx_last_updated (last_updated),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create users table (for admin dashboard compatibility)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(50),
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    is_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Indexes
    INDEX idx_email (email),
    INDEX idx_is_active (is_active),
    INDEX idx_is_admin (is_admin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create sessions table (for tracking user sessions)
CREATE TABLE IF NOT EXISTS user_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    session_start TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    session_end TIMESTAMP NULL,
    duration_minutes INT DEFAULT 0,
    tokens_used_in_session INT DEFAULT 0,
    cost_in_session DECIMAL(12, 8) DEFAULT 0.00000000,
    
    -- Foreign key relationship
    FOREIGN KEY (user_id) REFERENCES user_usage(user_id) ON DELETE CASCADE,
    
    -- Indexes
    INDEX idx_user_id (user_id),
    INDEX idx_session_start (session_start),
    INDEX idx_session_end (session_end)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert default admin user (for dashboard compatibility)
INSERT IGNORE INTO users (name, email, phone, password_hash, is_admin, is_active) 
VALUES (
    'Admin User',
    'admin@llmdashboard.com',
    '+1234567890',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj3QJflHQrxG', -- Admin123!
    TRUE,
    TRUE
);

-- Create a view for analytics (dashboard compatibility)
CREATE OR REPLACE VIEW analytics_view AS
SELECT 
    COUNT(DISTINCT uu.user_id) as total_users,
    COUNT(DISTINCT CASE WHEN u.is_admin = FALSE THEN uu.user_id END) as regular_users,
    COALESCE(SUM(uu.tokens_used), 0) as total_tokens,
    COALESCE(SUM(uu.cost), 0) as total_cost,
    COUNT(DISTINCT us.id) as total_sessions,
    COALESCE(AVG(us.duration_minutes), 0) as avg_session_duration
FROM user_usage uu
LEFT JOIN users u ON uu.user_id = u.email
LEFT JOIN user_sessions us ON uu.user_id = us.user_id;

-- Create a view for tokens over time (for charts)
CREATE OR REPLACE VIEW tokens_over_time AS
SELECT 
    YEAR(last_updated) as year,
    MONTH(last_updated) as month,
    SUM(tokens_used) as total_tokens,
    COUNT(DISTINCT user_id) as active_users
FROM user_usage 
WHERE last_updated >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
GROUP BY YEAR(last_updated), MONTH(last_updated)
ORDER BY year DESC, month DESC;

-- Create a view for cost per user (for charts)
CREATE OR REPLACE VIEW cost_per_user AS
SELECT 
    uu.user_id as user_name,
    uu.tokens_used,
    uu.cost as total_cost,
    uu.last_updated
FROM user_usage uu
WHERE uu.cost > 0
ORDER BY uu.cost DESC
LIMIT 20;

-- Create a view for monthly revenue (for charts)
CREATE OR REPLACE VIEW monthly_revenue AS
SELECT 
    YEAR(last_updated) as year,
    MONTH(last_updated) as month,
    SUM(cost) as total_revenue,
    COUNT(DISTINCT user_id) as paying_users
FROM user_usage 
WHERE cost > 0 AND last_updated >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
GROUP BY YEAR(last_updated), MONTH(last_updated)
ORDER BY year DESC, month DESC;

-- Database setup completed successfully!
-- You can now verify the setup by checking the tables in phpMyAdmin

-- To verify the setup manually, run these queries one by one:
-- DESCRIBE user_usage;
-- DESCRIBE users;
-- DESCRIBE user_sessions;
-- SELECT COUNT(*) FROM users;
-- SELECT * FROM analytics_view;

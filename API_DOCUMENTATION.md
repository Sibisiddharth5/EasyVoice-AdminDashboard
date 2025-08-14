# EasyVoice LLM Dashboard API Documentation

## Base URL
```
http://localhost:8000
```

## Authentication
Most endpoints require JWT token authentication. Include the token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

---

## 1. AUTHENTICATION ENDPOINTS

### 1.1 Admin Login
**Endpoint:** `POST /auth/admin-login`
**Description:** Login for admin users
**Authentication:** None required

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "admin_password"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "userId": "1",
  "name": "Admin User",
  "email": "admin@example.com",
  "phone": "+1234567890",
  "city": "Admin City",
  "state": "Admin State",
  "source": "admin created",
  "isAdmin": true,
  "isActive": true,
  "createdAt": "2024-01-15T10:30:00"
}
```

### 1.2 User Login
**Endpoint:** `POST /auth/user-login`
**Description:** Login for regular users
**Authentication:** None required

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "user_password"
}
```

**Response:** Same format as admin login but with `isAdmin: false`

---

## 2. USER MANAGEMENT ENDPOINTS

### 2.1 Create User (Admin Endpoint)
**Endpoint:** `POST /api/admin/users`
**Description:** Create a new user (no authentication required)
**Authentication:** None required

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "phone": "+1234567890",
  "city": "New York",
  "state": "NY",
  "password": "password123",
  "source": "admin_panel"
}
```

**URL Parameters:**
- `source` (optional): Source of user creation (e.g., `?source=website_signup`)

**Response:**
```json
{
  "success": true,
  "message": "User created successfully",
  "user": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+1234567890",
    "city": "New York",
    "state": "NY",
    "source": "admin_panel",
    "is_active": true,
    "created_at": "2024-01-15T10:30:00"
  }
}
```

### 2.2 Create User (Public Endpoint)
**Endpoint:** `POST /api/users`
**Description:** Create a new user (public registration)
**Authentication:** None required

**Request/Response:** Same as admin endpoint

### 2.3 Get All Users
**Endpoint:** `GET /api/admin/users`
**Description:** Get all users for admin dashboard
**Authentication:** None required

**Response:**
```json
{
  "success": true,
  "users": [
    {
      "id": 1,
      "_id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "phone": "+1234567890",
      "city": "New York",
      "state": "NY",
      "source": "website_signup",
      "isActive": true,
      "isAdmin": false,
      "createdAt": "2024-01-15T10:30:00",
      "tokensUsed": 1500,
      "cost": 8.805,
      "durationMinutes": 150
    }
  ]
}
```

### 2.4 Toggle User Status
**Endpoint:** `PATCH /api/admin/users/{user_id}/toggle-status`
**Description:** Activate or deactivate a user
**Authentication:** JWT token required

**URL Parameters:**
- `user_id`: ID of the user to toggle

**Response:**
```json
{
  "success": true,
  "message": "User activated successfully",
  "user": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "is_active": true
  }
}
```

---

## 3. USAGE TRACKING ENDPOINTS

### 3.1 Update Usage
**Endpoint:** `POST /update-usage`
**Description:** Update user's token usage and cost
**Authentication:** API Key required

**Headers:**
```
X-API-Key: your_api_key
```

**Request Body:**
```json
{
  "user_id": "123",
  "tokens_used": 100,
  "cost": 0.587
}
```

**Response:**
```json
{
  "status": "success",
  "message": "Usage updated successfully. Weekly total: 1600/4000 tokens",
  "weekly_tokens": 1600,
  "weekly_limit": 4000,
  "remaining_tokens": 2400
}
```

### 3.2 Update Tokens Only
**Endpoint:** `POST /update-tokens`
**Description:** Update only token usage (cost calculated automatically)
**Authentication:** API Key required

**Request Body:**
```json
{
  "user_id": "123",
  "tokens_used": 100
}
```

**Response:** Same as update-usage

### 3.3 Get User Usage
**Endpoint:** `GET /usage/{user_id}`
**Description:** Get current usage for a user
**Authentication:** None required

**Response:**
```json
{
  "tokens_used": 1500,
  "cost": 8.805
}
```

### 3.4 Get Weekly Usage
**Endpoint:** `GET /weekly-usage/{user_id}`
**Description:** Get user's weekly usage
**Authentication:** None required

**Response:**
```json
{
  "user_id": "123",
  "weekly_tokens": 1500,
  "remaining": 2500,
  "week_start": "2024-01-15T00:00:00",
  "week_end": "2024-01-21T23:59:59"
}
```

### 3.5 Get User Plan
**Endpoint:** `GET /user-plan/{user_id}`
**Description:** Get user's current plan information including token usage
**Authentication:** None required

**Response:**
```json
{
  "user_id": "123",
  "plan": "free",
  "name": "John Doe",
  "email": "john@example.com",
  "is_active": true,
  "created_at": "2024-01-15T10:30:00",
  "tokensUsed": 1500,
  "cost": 8.805,
  "weeklyTokens": 1500,
  "weeklyLimit": 4000
}
```

---

## 4. SERVICE VALIDATION ENDPOINTS

### 4.1 Check Service Access
**Endpoint:** `GET /can-use-service/{user_id}`
**Description:** Check if user can use the service
**Authentication:** None required

**Response:**
```json
{
  "can_use_service": true,
  "reason": "User can use the service",
  "user_id": "123",
  "weekly_tokens": 1500,
  "weekly_limit": 4000,
  "remaining_tokens": 2500
}
```

### 4.2 Check Token Reception
**Endpoint:** `GET /can-receive-tokens/{user_id}`
**Description:** Check if user can receive more tokens
**Authentication:** None required

**Response:**
```json
{
  "can_receive_tokens": true,
  "user_exists": true,
  "is_active": true,
  "is_not_admin": true,
  "under_weekly_limit": true,
  "weekly_tokens": 1500,
  "weekly_limit": 4000,
  "remaining_tokens": 2500
}
```

### 4.3 Test Token Addition
**Endpoint:** `GET /test-add-tokens/{user_id}/{tokens_to_add}`
**Description:** Test if adding tokens would be allowed
**Authentication:** None required

**Response:**
```json
{
  "user_id": "123",
  "user_name": "John Doe",
  "user_email": "john@example.com",
  "test_result": "ALLOWED",
  "reason": "User can receive the requested tokens",
  "would_accept_tokens": true,
  "current_weekly_tokens": 1500,
  "tokens_to_add": 100,
  "new_total_would_be": 1600,
  "weekly_limit": 4000
}
```

---

## 5. NOTIFICATION ENDPOINTS

### 5.1 Send Notification to All Users
**Endpoint:** `POST /send-notification`
**Description:** Send promotional notification to all active users
**Authentication:** None required

**Response:**
```json
{
  "success": true,
  "message": "Notifications sent successfully to 11 users",
  "details": {
    "total_users": 11,
    "sent_successfully": 11,
    "failed": 0,
    "notification": {
      "title": "🚀 Upgrade to Premium Plans!",
      "message": "Unlock advanced features with our Pro and Advanced plans. Get more minutes, better accuracy, and priority support!",
      "action_text": "View Plans",
      "action_url": "/plans",
      "type": "promotion"
    }
  }
}
```

---

## 6. PLANS ENDPOINTS

### 6.1 Get Available Plans
**Endpoint:** `GET /plans`
**Description:** Get all available subscription plans with detailed information
**Authentication:** None required

**Response:**
```json
{
  "success": true,
  "plans": [
    {
      "id": "free",
      "name": "Free Plan",
      "base_price": 0,
      "currency": "₹",
      "usage_charge": 0.50,
      "included_minutes": 50,
      "billing_period": "monthly",
      "features": [
        "Real-time transcription",
        "Basic text translation",
        "Email support (48-hour response time)"
      ],
      "best_for": "First-time users & light personal usage",
      "description": "₹0 (one-time signup)",
      "usage_description": "₹0.50 per minute after 50 free minutes/month",
      "support": "Email support (48-hour response time)",
      "popular": false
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
      "popular": true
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
      "popular": false
    }
  ],
  "comparison": {
    "free_minutes": {
      "free": 50,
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
```

---

## 7. ANALYTICS ENDPOINTS

### 5.1 Get Analytics
**Endpoint:** `GET /api/admin/analytics`
**Description:** Get analytics data for admin dashboard
**Authentication:** None required

**Response:**
```json
{
  "success": true,
  "analytics": {
    "overallStats": {
      "totalUsers": 25,
      "activeUsers": 20,
      "totalTokens": 45000,
      "totalCost": 264.15,
      "totalSessions": 150,
      "avgSessionDuration": 12.5
    },
    "monthlyUsage": [
      {
        "month": "Jan 2024",
        "tokens": 15000,
        "cost": 88.05,
        "users": 10
      }
    ]
  }
}
```

---

## 8. HEALTH CHECK ENDPOINTS

### 8.1 Root Health Check
**Endpoint:** `GET /`
**Description:** Basic health check
**Authentication:** None required

**Response:**
```json
{
  "message": "EasyVoice LLM Dashboard API is running",
  "status": "healthy",
  "version": "1.0.0"
}
```

### 8.2 Detailed Health Check
**Endpoint:** `GET /health`
**Description:** Detailed health check with database status
**Authentication:** None required

**Response:**
```json
{
  "message": "EasyVoice LLM Dashboard API is healthy",
  "status": "healthy",
  "database": "connected",
  "database_type": "MySQL",
  "timestamp": "2024-01-15T10:30:00"
}
```

---

## 9. ADMINISTRATIVE ENDPOINTS

### 9.1 Manual Deactivation Check
**Endpoint:** `POST /manual-deactivation-check`
**Description:** Manually trigger deactivation check for users exceeding limits
**Authentication:** API Key required

**Response:**
```json
{
  "success": true,
  "message": "Weekly usage check completed. Users processed for 4000 tokens/week limit.",
  "deactivated_count": 3
}
```

### 9.2 Debug Weekly Usage
**Endpoint:** `GET /debug-weekly-usage/{user_id}`
**Description:** Debug endpoint to check user's weekly usage
**Authentication:** None required

**Response:**
```json
{
  "user_id": "123",
  "weekly_tokens": 1500,
  "week_start": "2024-01-15T00:00:00",
  "week_end": "2024-01-21T23:59:59",
  "limit": 4000,
  "remaining": 2500,
  "percentage_used": 37.5
}
```

---

## Error Responses

All endpoints return error responses in this format:

```json
{
  "success": false,
  "message": "Error description",
  "detail": "Additional error details (optional)"
}
```

Common HTTP status codes:
- `200`: Success
- `400`: Bad Request
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `500`: Internal Server Error

---

## Rate Limiting

Currently, no rate limiting is implemented, but it's recommended for production use.

## API Key Authentication

For endpoints requiring API key authentication, include the key in the header:
```
X-API-Key: your_api_key_here
```

## Source Tracking

When creating users, you can track the source using:
1. URL parameter: `?source=website_signup`
2. Request body field: `"source": "mobile_app"`
3. Default: `"admin created"`

Priority: URL parameter > Request body > Default

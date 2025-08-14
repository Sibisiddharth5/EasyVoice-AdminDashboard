# 🚀 EasyVoice LLM Dashboard - Complete API Guide

## Base URL
```
http://localhost:8000
```

## 📋 Complete API List (29 Endpoints)

---

## 🔐 AUTHENTICATION APIS (2)

### 1. Admin Login
**POST** `/auth/admin-login`
```bash
curl -X POST http://localhost:8000/auth/admin-login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "admin_password"}'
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
  "plan": "free",
  "isAdmin": true,
  "isActive": true,
  "createdAt": "2024-01-15T10:30:00",
  "tokensUsed": 0,
  "cost": 0.0,
  "weeklyTokens": 0,
  "weeklyLimit": 4000
}
```

### 2. User Login
**POST** `/auth/user-login`
```bash
curl -X POST http://localhost:8000/auth/user-login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "user_password"}'
```
**Response:** Same format as admin login but with `isAdmin: false` and actual token usage data for regular users:
```json
{
  "success": true,
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "userId": "25",
  "name": "Test User",
  "email": "user@example.com",
  "phone": "+1234567890",
  "city": "User City",
  "state": "User State",
  "source": "admin created",
  "plan": "free",
  "isAdmin": false,
  "isActive": true,
  "createdAt": "2024-01-15T10:30:00",
  "tokensUsed": 150,
  "cost": 0.8805,
  "weeklyTokens": 150,
  "weeklyLimit": 4000
}
```

---

## 👥 USER MANAGEMENT APIS (4)

### 3. Create User (Admin)
**POST** `/api/admin/users`
```bash
curl -X POST http://localhost:8000/api/admin/users \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+1234567890",
    "city": "New York",
    "state": "NY",
    "password": "password123"
  }'
```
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
    "source": "admin created",
    "plan": "free",
    "is_active": true,
    "created_at": "2024-01-15T10:30:00"
  }
}
```

### 4. Create User (Public)
**POST** `/api/users`
```bash
curl -X POST http://localhost:8000/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Doe",
    "email": "jane@example.com",
    "phone": "+1234567890",
    "city": "Los Angeles",
    "state": "CA",
    "password": "password123"
  }'
```
**Response:** Same format as admin user creation

### 5. Get All Users
**GET** `/api/admin/users`
```bash
curl http://localhost:8000/api/admin/users
```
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
      "plan": "free",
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

### 6. Toggle User Status
**PATCH** `/api/admin/users/{user_id}/toggle-status`
```bash
curl -X PATCH http://localhost:8000/api/admin/users/123/toggle-status \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```
**Response:**
```json
{
  "success": true,
  "message": "User activated successfully",
  "user": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com",
    "plan": "free",
    "is_active": true
  }
}
```

---

## 📊 USAGE TRACKING APIS (4) - No Authentication Required

### 7. Update Usage
**POST** `/update-usage`
```bash
curl -X POST http://localhost:8000/update-usage \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "123",
    "tokens_used": 100,
    "cost": 0.587
  }'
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

### 8. Update Tokens Only
**POST** `/update-tokens`
```bash
curl -X POST http://localhost:8000/update-tokens \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "123",
    "tokens_used": 100
  }'
```
**Response:** Same as update-usage

### 9. Get User Usage
**GET** `/usage/{user_id}`
```bash
curl http://localhost:8000/usage/123
```
**Response:**
```json
{
  "tokens_used": 1500,
  "cost": 8.805
}
```

### 10. Get User Plan
**GET** `/user-plan/{user_id}`
```bash
curl http://localhost:8000/user-plan/123
```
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

## ✅ SERVICE VALIDATION APIS (3)

### 11. Check Service Access
**GET** `/can-use-service/{user_id}`
```bash
curl http://localhost:8000/can-use-service/123
```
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

### 12. Check Token Reception
**GET** `/can-receive-tokens/{user_id}`
```bash
curl http://localhost:8000/can-receive-tokens/123
```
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

### 13. Test Token Addition
**GET** `/test-add-tokens/{user_id}/{tokens_to_add}`
```bash
curl http://localhost:8000/test-add-tokens/123/100
```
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

## 🔔 NOTIFICATION APIS (1)

### 14. Send Notification to All Users
**POST** `/send-notification`
```bash
curl -X POST http://localhost:8000/send-notification
```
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
      "message": "Unlock advanced features with our Pro and Advanced plans...",
      "action_text": "View Plans",
      "action_url": "/plans",
      "type": "promotion"
    }
  }
}
```

---

## 💰 PLANS APIS (1)

### 15. Get Available Plans
**GET** `/plans`
```bash
curl http://localhost:8000/plans
```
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
      "popular": false
    },
    {
      "id": "pro",
      "name": "Pro Plan",
      "base_price": 499,
      "currency": "₹",
      "usage_charge": 0.40,
      "included_minutes": 500,
      "popular": true
    },
    {
      "id": "advanced",
      "name": "Advanced Plan",
      "base_price": 1499,
      "currency": "₹",
      "usage_charge": 0.25,
      "included_minutes": 2000,
      "popular": false
    }
  ]
}
```

---

## 📈 ANALYTICS APIS (1)

### 16. Get Analytics
**GET** `/api/admin/analytics`
```bash
curl http://localhost:8000/api/admin/analytics
```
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
    }
  }
}
```

---

## 🏥 HEALTH CHECK APIS (2)

### 17. Root Health Check
**GET** `/`
```bash
curl http://localhost:8000/
```
**Response:**
```json
{
  "message": "EasyVoice LLM Dashboard API is running",
  "status": "healthy",
  "version": "1.0.0"
}
```

### 18. Detailed Health Check
**GET** `/health`
```bash
curl http://localhost:8000/health
```
**Response:**
```json
{
  "status": "healthy",
  "database": "connected",
  "database_type": "MySQL",
  "timestamp": "2024-01-15T10:30:00"
}
```

---

## 🔧 ADMINISTRATIVE APIS (11)

### 19. Manual Deactivation Check
**POST** `/admin/check-deactivation`
```bash
curl -X POST http://localhost:8000/admin/check-deactivation \
  -H "X-API-Key: your_api_key"
```

### 20-29. Debug/Admin Endpoints
- **GET** `/check-user-status/{user_id}` - Check user service access
- **GET** `/test-token-security/{user_id}` - Test token security
- **GET** `/debug/weekly-usage/{user_id}` - Debug weekly usage
- **GET** `/debug/user-usage/{user_id}` - Debug user usage
- **GET** `/debug/all-users-usage` - Debug all users usage
- **GET** `/debug/user-tokens/{user_id}` - Debug user tokens
- **GET** `/debug/user-exists/{user_id}` - Check if user exists
- **GET** `/debug/user-active/{user_id}` - Check if user is active
- **GET** `/debug/user-admin/{user_id}` - Check if user is admin
- **GET** `/debug/user-weekly-limit/{user_id}` - Check weekly limit
- **GET** `/test-add-tokens/{user_id}/{tokens}` - Test token addition

---

## 🔑 Authentication Methods

### 1. JWT Token (Admin Operations)
```bash
-H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 2. API Key (Service Operations)
```bash
-H "X-API-Key: your_api_key"
```

### 3. No Authentication (Public Endpoints)
Most read operations and user creation don't require authentication.

---

## 📊 Key Features

### ✅ User Management
- Create users with automatic "free" plan assignment
- Toggle user status (activate/deactivate)
- Track user source (admin created, website signup, etc.)
- **Plan field included in ALL user responses**

### ✅ Usage Tracking
- Token-based usage monitoring
- Weekly limits (4000 tokens/week)
- Automatic cost calculation
- Real-time usage validation
- **No authentication required** for usage updates

### ✅ Plan Management
- **3-tier pricing**: Free (₹0), Pro (₹499), Advanced (₹1,499)
- Usage-based billing per minute
- Feature differentiation
- Plan information in all user responses

### ✅ Notifications
- Bulk notifications to all active users
- Promotional content support
- Success/failure tracking

---

## 🚨 Important Notes

1. **Plan Field**: ALL user-related API responses now include the `plan` field
2. **Weekly Limits**: Users auto-deactivated when exceeding 4000 tokens/week
3. **Default Plan**: All new users get "free" plan automatically
4. **Source Tracking**: User creation source tracked via URL parameters
5. **Removed API**: `activate-all` endpoint has been removed
6. **Filter Position**: Status filter moved to far right of table
7. **Token Usage APIs**: No authentication required for `/update-usage` and `/update-tokens` endpoints
8. **Login Response**: All login responses now include token usage data (`tokensUsed`, `cost`, `weeklyTokens`, `weeklyLimit`)

---

## 📱 Total APIs: 29 Endpoints
- **Authentication**: 2 APIs
- **User Management**: 4 APIs
- **Usage Tracking**: 4 APIs
- **Service Validation**: 3 APIs
- **Notifications**: 1 API
- **Plans**: 1 API
- **Analytics**: 1 API
- **Health Check**: 2 APIs
- **Administrative**: 11 APIs

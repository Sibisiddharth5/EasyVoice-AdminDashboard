// API Configuration for the LLM Dashboard
// This file centralizes all API endpoint configurations

// Base URL for the Python/FastAPI backend
export const API_BASE_URL = 'http://localhost:8000';

// API endpoints
export const API_ENDPOINTS = {
  // Health check
  health: '/health',
  
  // Authentication endpoints (FastAPI backend)
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout'
  },
  
  // Admin endpoints (already exist in Python backend)
  admin: {
    users: '/api/admin/users',
    analytics: '/api/admin/analytics',
    toggleUserStatus: (userId) => `/api/admin/users/${userId}/toggle-status`
  },

  // Public user creation endpoint (no authentication required)
  users: {
    create: '/api/users'
  },
  
  // Usage endpoints (already exist in Python backend)
  usage: {
    update: '/update-usage',
    get: (userId) => `/usage/${userId}`
  }
};

// Helper function to build full URL
export const buildApiUrl = (endpoint) => {
  return `${API_BASE_URL}${endpoint}`;
};

// Default headers for API requests
export const getDefaultHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

// Headers for public API requests (no authentication)
export const getPublicHeaders = () => {
  return {
    'Content-Type': 'application/json'
  };
};

// API key for backend requests (if needed)
export const API_KEY = 'token_api_key_12345_secure_random_string';

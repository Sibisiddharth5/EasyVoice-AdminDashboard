import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { colors, typography, spacing, borderRadius, shadows, components, animations } from '../styles/theme';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import './ModernAdminDashboard.css';

function ModernAdminDashboard() {
  const [users, setUsers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [userToToggle, setUserToToggle] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [showUserDetails, setShowUserDetails] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    phone: '',
    email: '',
    city: '',
    state: '',
    password: ''
  });
  const [createUserError, setCreateUserError] = useState('');
  const [createUserSuccess, setCreateUserSuccess] = useState('');
  const [burnRate, setBurnRate] = useState(0);
  const [burnRateHistory, setBurnRateHistory] = useState([]);
  const [lastTotalTokens, setLastTotalTokens] = useState(0);
  const navigate = useNavigate();

  // Animation on mount
  useEffect(() => {
    setIsVisible(true);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showFilterDropdown && !event.target.closest('.custom-filter-container')) {
        setShowFilterDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showFilterDropdown]);

  // Handle logout
  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  // Fetch users
  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_BASE_URL}${API_ENDPOINTS.admin.users}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        // Fetch weekly usage for each user
        const usersWithWeeklyData = await Promise.all(
          (response.data.users || []).map(async (user) => {
            if (!user.isAdmin) {
              const weeklyData = await fetchWeeklyUsage(user.id);
              return {
                ...user,
                weeklyTokens: weeklyData.weekly_tokens || 0,
                weeklyRemaining: weeklyData.remaining || 4000,
                weekStart: weeklyData.week_start,
                weekEnd: weeklyData.week_end
              };
            }
            return user;
          })
        );
        setUsers(usersWithWeeklyData);
      }
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  // Fetch analytics
  const fetchAnalytics = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_BASE_URL}${API_ENDPOINTS.admin.analytics}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        setAnalytics(response.data.analytics);
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
      // Fallback to test endpoint
      try {
        const testResponse = await axios.get(`${API_BASE_URL}/test-analytics`);
        if (testResponse.data.success) {
          setAnalytics(testResponse.data.analytics);
        }
      } catch (testErr) {
        console.error('Error fetching test analytics:', testErr);
      }
    }
  };

  // Load data on mount
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchUsers(), fetchAnalytics()]);
      setLoading(false);
    };
    loadData();
  }, []);



  // Auto-deactivate users who exceed weekly limit on component mount
  useEffect(() => {
    const autoDeactivateUsers = async () => {
      if (users.length > 0) {
        // Check for users who exceed weekly limit and deactivate them
        const usersToDeactivate = users.filter(user =>
          user.isActive &&
          !user.isAdmin &&
          getWeeklyTokenCount(user) >= 4000
        );

        if (usersToDeactivate.length > 0) {
          console.log(`Found ${usersToDeactivate.length} users exceeding weekly limit, deactivating them...`);

          const token = localStorage.getItem('token');
          for (const user of usersToDeactivate) {
            try {
              await axios.patch(
                `${API_BASE_URL}${API_ENDPOINTS.admin.toggleUserStatus(user.id)}`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
              );
              console.log(`Auto-deactivated user ${user.name} for exceeding weekly token limit`);
            } catch (err) {
              console.error(`Failed to auto-deactivate user ${user.name}:`, err);
            }
          }

          // Refresh users after deactivation
          setTimeout(() => {
            fetchUsers();
          }, 1000);
        }
      }
    };

    autoDeactivateUsers();
  }, [users.length]);





  // Real-time burn rate calculation
  useEffect(() => {
    const interval = setInterval(() => {
      let currentBurnRate = 0;
      if (analytics?.overallStats?.totalTokens > 0) {
        const currentTotal = analytics.overallStats.totalTokens;

        if (lastTotalTokens > 0) {
          const tokenIncrease = currentTotal - lastTotalTokens;
          currentBurnRate = Math.max(0, tokenIncrease * 12);
        } else {
          currentBurnRate = Math.floor(currentTotal / 1000) + Math.floor(Math.random() * 10);
        }

        setLastTotalTokens(currentTotal);
      }

      setBurnRate(currentBurnRate);
      setBurnRateHistory(prev => {
        const newHistory = [...prev, currentBurnRate];
        return newHistory.slice(-20); // Keep last 20 readings
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [analytics, lastTotalTokens]);

  // Handle phone number input (numbers only)
  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/[^\d\s\-\(\)\+]/g, '');
    setNewUser({ ...newUser, phone: value });
  };

  // Handle user name click to show details
  const handleUserNameClick = (user) => {
    setSelectedUser(user);
    setShowUserDetails(true);
  };

  // Close user details popup
  const closeUserDetails = () => {
    setSelectedUser(null);
    setShowUserDetails(false);
  };

  // Create new user
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateUserError('');
    setCreateUserSuccess('');

    // Validate required fields
    if (!newUser.name || !newUser.email || !newUser.phone || !newUser.city || !newUser.state || !newUser.password) {
      setCreateUserError('All fields are required');
      return;
    }

    try {
      // Use the new public endpoint that doesn't require authentication
      const response = await axios.post(`${API_BASE_URL}${API_ENDPOINTS.users.create}`, newUser, {
        headers: { 'Content-Type': 'application/json' }
      });

      if (response.data.success) {
        setCreateUserSuccess('User created successfully!');
        setNewUser({ name: '', phone: '', email: '', city: '', state: '', password: '' });
        setShowCreateUser(false);
        await fetchUsers();
      } else {
        setCreateUserError(response.data.message || 'Failed to create user');
      }
    } catch (err) {
      console.error('Create user error:', err);
      setCreateUserError(err.response?.data?.message || 'Failed to create user');
    }
  };

  // Show confirmation modal for user status toggle
  const handleToggleUserStatus = (user) => {
    setUserToToggle(user);
    setShowConfirmModal(true);
  };

  // Confirm user status toggle
  const confirmToggleUserStatus = async () => {
    if (!userToToggle) return;

    try {
      const token = localStorage.getItem('token');
      console.log(`Toggling status for user ${userToToggle.name} (ID: ${userToToggle.id})`);

      const response = await axios.patch(
        `${API_BASE_URL}${API_ENDPOINTS.admin.toggleUserStatus(userToToggle.id)}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      console.log('Toggle response:', response.data);

      if (response.data.success) {
        console.log(`Successfully toggled user ${userToToggle.name} status`);
        setShowConfirmModal(false);
        setUserToToggle(null);

        // Refresh users after a short delay
        setTimeout(() => {
          fetchUsers();
        }, 500);
      } else {
        console.error('Toggle failed:', response.data.message);
        alert(response.data.message || 'Failed to update user status');
      }
    } catch (err) {
      console.error('Error toggling user status:', err);
      alert(err.response?.data?.message || 'Failed to update user status');
    }
  };



  // Filter users based on search and status
  const filteredUsers = users.filter(user => {
    const matchesSearch = user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         user.email?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' ||
                         (statusFilter === 'active' && user.isActive) ||
                         (statusFilter === 'inactive' && !user.isActive);
    return matchesSearch && matchesStatus;
  });

  // Get regular users count (non-admin users)
  const getRegularUsersCount = () => {
    return users.filter(user => !user.isAdmin).length;
  };

  // Get active users count (non-admin active users who haven't reached weekly limit)
  const getActiveUsersCount = () => {
    return users.filter(user => !user.isAdmin && user.isActive && getWeeklyTokenCount(user) < 4000).length;
  };

  // Helper function to get token count consistently (total tokens)
  const getTokenCount = (user) => {
    return user.tokensUsed || user.tokens_used || 0;
  };

  // Helper function to get weekly token count
  const getWeeklyTokenCount = (user) => {
    return user.weeklyTokens || 0;
  };

  // Helper function to calculate minutes from tokens
  // Assuming 1 token = approximately 0.75 words, and average reading speed is 200 words per minute
  // So 1 minute ≈ 267 tokens (200 words / 0.75 words per token)
  const getMinutesFromTokens = (tokens) => {
    const tokensPerMinute = 267; // Approximate tokens per minute
    return Math.round((tokens / tokensPerMinute) * 10) / 10; // Round to 1 decimal place
  };

  // Fetch weekly usage data for a user
  const fetchWeeklyUsage = async (userId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/debug/weekly-usage/${userId}`);
      return response.data;
    } catch (err) {
      console.error('Error fetching weekly usage:', err);
      return { weekly_tokens: 0, remaining: 4000 };
    }
  };



  // Analytics functions from old dashboard
  const getUserActivityTimeline = () => {
    if (!users || users.length === 0) return [];

    const allUsers = users.filter(user => !user.isAdmin);

    return allUsers.map(user => ({
      name: user.name,
      tokensUsed: user.tokens_used || 0,
      cost: (user.tokens_used || 0) * 0.00587,
      isActive: user.isActive,
      efficiency: user.tokens_used > 0 ? Math.round((user.tokens_used / ((user.tokens_used * 0.00587) / 0.00587)) * 100) : 0,
      status: (user.tokens_used || 0) >= 4000 ? 'blocked' :
              (user.tokens_used || 0) > 3000 ? 'critical' :
              (user.tokens_used || 0) > 2000 ? 'high' :
              (user.tokens_used || 0) > 1000 ? 'medium' : 'low',
      weeklyLimit: 4000,
      weeklyRemaining: Math.max(0, 4000 - (user.tokens_used || 0)),
      canUseService: (user.tokens_used || 0) < 4000 && user.isActive,
      createdAt: user.created_at
    })).sort((a, b) => b.tokensUsed - a.tokensUsed);
  };

  const getCostEfficiencyData = () => {
    if (!users || users.length === 0) return [];

    return users.filter(user => !user.isAdmin && (user.tokensUsed || user.tokens_used || 0) > 0).map(user => ({
      name: user.name,
      efficiency: (user.tokensUsed || user.tokens_used || 0) > 0 ? Math.round(((user.tokensUsed || user.tokens_used || 0) * 0.8) / (user.tokensUsed || user.tokens_used || 0) * 100) : 0,
      tokensUsed: user.tokensUsed || user.tokens_used || 0,
      cost: (user.tokensUsed || user.tokens_used || 0) * 0.00587
    })).sort((a, b) => b.efficiency - a.efficiency);
  };

  const getMonthlyUsageChart = () => {
    if (!analytics?.tokensOverTime || analytics.tokensOverTime.length === 0) {
      const currentMonth = new Date();
      const currentTokens = analytics?.overallStats?.totalTokens || 0;
      const currentCost = analytics?.overallStats?.totalCost || 0;

      if (currentTokens > 0) {
        return [{
          month: `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}`,
          tokens: currentTokens,
          cost: currentCost,
          users: analytics?.overallStats?.totalUsers || 0
        }];
      }
      return [];
    }

    return analytics.tokensOverTime.map(item => ({
      month: `${item._id.year}-${String(item._id.month).padStart(2, '0')}`,
      tokens: item.totalTokens,
      cost: item.totalTokens * 0.00587,
      users: item.activeUsers
    }));
  };

  const getUsersByStateChart = () => {
    if (!users || users.length === 0) return [];

    const stateData = {};

    users.filter(user => !user.isAdmin && user.state).forEach(user => {
      const state = user.state;
      if (!stateData[state]) {
        stateData[state] = {
          state: state,
          userCount: 0,
          activeUsers: 0,
          totalTokens: 0,
          totalCost: 0
        };
      }

      stateData[state].userCount += 1;
      if (user.isActive) stateData[state].activeUsers += 1;
      stateData[state].totalTokens += user.tokensUsed || user.tokens_used || 0;
      stateData[state].totalCost += (user.tokensUsed || user.tokens_used || 0) * 0.00587;
    });

    return Object.values(stateData)
      .sort((a, b) => b.userCount - a.userCount)
      .slice(0, 5);
  };

  // New Chart 1: User Registration Trends (Last 7 days)
  const getUserRegistrationTrends = () => {
    if (!users || users.length === 0) return [];

    const last7Days = [];
    const today = new Date();

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      last7Days.push({
        date: date.toISOString().split('T')[0],
        day: date.toLocaleDateString('en-US', { weekday: 'short' }),
        registrations: 0
      });
    }

    users.filter(user => !user.isAdmin && user.createdAt).forEach(user => {
      const userDate = new Date(user.createdAt).toISOString().split('T')[0];
      const dayData = last7Days.find(day => day.date === userDate);
      if (dayData) {
        dayData.registrations += 1;
      }
    });

    return last7Days;
  };

  // New Chart 2: Token Usage Distribution
  const getTokenUsageDistribution = () => {
    if (!users || users.length === 0) return [];

    const ranges = [
      { label: '0 tokens', min: 0, max: 0, count: 0, color: '#f0fdf4' },
      { label: '1-100 tokens', min: 1, max: 100, count: 0, color: '#dcfce7' },
      { label: '101-500 tokens', min: 101, max: 500, count: 0, color: '#bbf7d0' },
      { label: '501-1000 tokens', min: 501, max: 1000, count: 0, color: '#86efac' },
      { label: '1001-2000 tokens', min: 1001, max: 2000, count: 0, color: '#4ade80' },
      { label: '2001-3000 tokens', min: 2001, max: 3000, count: 0, color: '#22c55e' },
      { label: '3001-4000 tokens', min: 3001, max: 4000, count: 0, color: '#16a34a' },
      { label: '4000+ tokens', min: 4001, max: Infinity, count: 0, color: '#15803d' }
    ];

    users.filter(user => !user.isAdmin).forEach(user => {
      const tokens = getTokenCount(user);
      const range = ranges.find(r => tokens >= r.min && tokens <= r.max);
      if (range) {
        range.count += 1;
      }
    });

    return ranges.filter(range => range.count > 0);
  };

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.loadingContent}>
          <div style={styles.loadingSpinner}></div>
          <h2 style={styles.loadingTitle}>Loading Dashboard...</h2>
          <p style={styles.loadingText}>Preparing your EasyVoice admin experience</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.appContainer}>
      {/* Modern Sidebar */}
      <div style={{
        ...styles.sidebar,
        transform: isVisible ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)'
      }}>
        <div style={styles.sidebarHeader}>
          <div style={styles.logo}>
            <div style={styles.logoIcon}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="currentColor" strokeWidth="2"/>
                <path d="M2 17L12 22L22 17" stroke="currentColor" strokeWidth="2"/>
                <path d="M2 12L12 17L22 12" stroke="currentColor" strokeWidth="2"/>
              </svg>
            </div>
            <div style={styles.logoText}>
              <span style={styles.logoTitle}>EasyVoice</span>
              <span style={styles.logoSubtitle}>Admin Portal</span>
            </div>
          </div>
        </div>

        <nav style={styles.navigation}>
          {[
            { id: 'overview', label: 'Dashboard' },
            { id: 'analytics', label: 'Analytics' },
            { id: 'users', label: 'Users' }
          ].map((item, index) => (
            <div
              key={item.id}
              className="nav-item"
              style={{
                ...styles.navItem,
                ...(activeTab === item.id ? styles.navItemActive : {}),
                animationDelay: `${index * 0.1}s`
              }}
              onClick={() => setActiveTab(item.id)}
            >
              <span style={styles.navText}>{item.label}</span>
              {activeTab === item.id && <div style={styles.navIndicator}></div>}
            </div>
          ))}
        </nav>

        <div style={styles.sidebarFooter}>
          <div style={styles.adminInfo}>
            <div style={styles.adminAvatar}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" stroke="currentColor" strokeWidth="2"/>
                <circle cx="12" cy="7" r="4" stroke="currentColor" strokeWidth="2"/>
              </svg>
            </div>
            <div style={styles.adminDetails}>
              <span style={styles.adminName}>Admin</span>
              <span style={styles.adminRole}>Administrator</span>
            </div>
          </div>
          <button className="sidebar-action" style={styles.logoutBtn} onClick={handleLogout}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M9 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H9" stroke="currentColor" strokeWidth="2"/>
              <polyline points="16,17 21,12 16,7" stroke="currentColor" strokeWidth="2"/>
              <line x1="21" y1="12" x2="9" y2="12" stroke="currentColor" strokeWidth="2"/>
            </svg>
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div style={styles.mainContent}>
        <div style={{
          ...styles.contentHeader,
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'translateY(0)' : 'translateY(20px)',
          transition: 'all 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.2s'
        }}>
          <div style={styles.headerContent}>
            <h1 style={styles.welcomeTitle}>
              Welcome back, Admin
            </h1>
            <p style={styles.welcomeSubtitle}>
              Here's what's happening with your EasyVoice platform today.
            </p>
          </div>
          <div style={styles.headerActions}>
            <div style={styles.dateTime}>
              <span style={styles.currentDate}>{new Date().toLocaleDateString('en-US', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}</span>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div style={styles.contentBody}>
          {activeTab === 'overview' && (
            <div style={{
              ...styles.overview,
              opacity: isVisible ? 1 : 0,
              transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
              transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.4s'
            }}>
              {/* Stats Grid */}
              {analytics?.overallStats && (
                <div style={styles.statsGrid}>
                  {[
                    {
                      title: 'Total Users',
                      value: getRegularUsersCount(),
                      color: colors.primary[500],
                      gradient: colors.gradients.primary
                    },
                    {
                      title: 'Active Users',
                      value: getActiveUsersCount(),
                      color: colors.secondary[500],
                      gradient: colors.gradients.secondary
                    },
                    {
                      title: 'Total Tokens',
                      value: analytics.overallStats.totalTokens?.toLocaleString(),
                      color: colors.accent[500],
                      gradient: colors.gradients.accent
                    },
                    {
                      title: 'Revenue',
                      value: `₹${analytics.overallStats.totalCost?.toFixed(2)}`,
                      color: colors.success[500],
                      gradient: colors.gradients.success
                    }
                  ].map((stat, index) => (
                    <div
                      key={stat.title}
                      className="stat-card"
                      style={{
                        ...styles.statCard,
                        animationDelay: `${index * 0.1}s`
                      }}
                    >
                      <div style={styles.statCardContent}>
                        <div style={styles.statHeader}>
                          <div style={styles.statTrend}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                              <polyline points="23,6 13.5,15.5 8.5,10.5 1,18" stroke={stat.color} strokeWidth="2"/>
                              <polyline points="17,6 23,6 23,12" stroke={stat.color} strokeWidth="2"/>
                            </svg>
                          </div>
                        </div>
                        <div style={styles.statContent}>
                          <h3 style={styles.statLabel}>{stat.title}</h3>
                          <p style={styles.statValue}>{stat.value}</p>
                        </div>
                      </div>
                      <div style={{...styles.statGlow, background: stat.gradient}}></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'analytics' && (
            <div style={{
              ...styles.analytics,
              opacity: isVisible ? 1 : 0,
              transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
              transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.4s'
            }}>
              <div style={styles.sectionHeader}>
                <h2 style={styles.sectionTitle}>Analytics Overview</h2>
                <p style={styles.sectionSubtitle}>Detailed insights into your platform performance</p>
              </div>

              {analytics ? (
                <div style={styles.analyticsGrid}>
                  {/* Token Usage Overview */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>Token Usage Overview</h3>
                    <div style={styles.tokenOverviewContainer}>
                      <div style={styles.tokenOverviewStats}>
                        <div style={styles.tokenStat}>
                          <span style={styles.tokenStatValue}>{analytics.overallStats?.totalTokens?.toLocaleString() || '0'}</span>
                          <span style={styles.tokenStatLabel}>Total Tokens Used</span>
                        </div>
                        <div style={styles.tokenStat}>
                          <span style={styles.tokenStatValue}>₹{analytics.overallStats?.totalCost?.toFixed(2) || '0.00'}</span>
                          <span style={styles.tokenStatLabel}>Total Revenue</span>
                        </div>
                        <div style={styles.tokenStat}>
                          <span style={styles.tokenStatValue}>{users.filter(u => getTokenCount(u) >= 4000).length}</span>
                          <span style={styles.tokenStatLabel}>Users at Limit</span>
                        </div>
                        <div style={styles.tokenStat}>
                          <span style={styles.tokenStatValue}>{users.length > 0 ? Math.round((analytics.overallStats?.totalTokens || 0) / users.length) : 0}</span>
                          <span style={styles.tokenStatLabel}>Avg Tokens/User</span>
                        </div>
                      </div>
                      <div style={styles.tokenDistributionChart}>
                        <div style={styles.chartTitle}>Token Distribution</div>
                        <div style={styles.distributionBars}>
                          {[
                            { label: '0-1000', count: users.filter(u => getTokenCount(u) >= 0 && getTokenCount(u) < 1000).length, color: '#22c55e' },
                            { label: '1000-2000', count: users.filter(u => getTokenCount(u) >= 1000 && getTokenCount(u) < 2000).length, color: '#84cc16' },
                            { label: '2000-3000', count: users.filter(u => getTokenCount(u) >= 2000 && getTokenCount(u) < 3000).length, color: '#f59e0b' },
                            { label: '3000-4000', count: users.filter(u => getTokenCount(u) >= 3000 && getTokenCount(u) < 4000).length, color: '#ef4444' },
                            { label: '4000+', count: users.filter(u => getTokenCount(u) >= 4000).length, color: '#7f1d1d' }
                          ].map((range, index) => (
                            <div key={index} style={styles.distributionBar}>
                              <div style={styles.distributionLabel}>{range.label}</div>
                              <div style={styles.distributionBarContainer}>
                                <div
                                  style={{
                                    ...styles.distributionBarFill,
                                    width: `${users.length > 0 ? (range.count / users.length) * 100 : 0}%`,
                                    backgroundColor: range.color
                                  }}
                                />
                              </div>
                              <div style={styles.distributionCount}>{range.count}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* User Status Analysis */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>User Status Analysis</h3>
                    <div style={styles.statusAnalysisContainer}>
                      <div style={styles.statusGrid}>
                        <div style={styles.statusCard}>
                          <div style={styles.statusNumber}>{users.filter(u => u.isActive && !u.isAdmin).length}</div>
                          <div style={styles.statusLabel}>Active Users</div>
                          <div style={styles.statusBar}>
                            <div style={{
                              ...styles.statusBarFill,
                              width: `${users.length > 0 ? (users.filter(u => u.isActive && !u.isAdmin).length / users.filter(u => !u.isAdmin).length) * 100 : 0}%`,
                              backgroundColor: '#22c55e'
                            }} />
                          </div>
                        </div>
                        <div style={styles.statusCard}>
                          <div style={styles.statusNumber}>{users.filter(u => !u.isActive && !u.isAdmin).length}</div>
                          <div style={styles.statusLabel}>Inactive Users</div>
                          <div style={styles.statusBar}>
                            <div style={{
                              ...styles.statusBarFill,
                              width: `${users.length > 0 ? (users.filter(u => !u.isActive && !u.isAdmin).length / users.filter(u => !u.isAdmin).length) * 100 : 0}%`,
                              backgroundColor: '#6b7280'
                            }} />
                          </div>
                        </div>
                        <div style={styles.statusCard}>
                          <div style={styles.statusNumber}>{users.filter(u => getTokenCount(u) >= 4000).length}</div>
                          <div style={styles.statusLabel}>At Token Limit</div>
                          <div style={styles.statusBar}>
                            <div style={{
                              ...styles.statusBarFill,
                              width: `${users.length > 0 ? (users.filter(u => getTokenCount(u) >= 4000).length / users.filter(u => !u.isAdmin).length) * 100 : 0}%`,
                              backgroundColor: '#ef4444'
                            }} />
                          </div>
                        </div>
                        <div style={styles.statusCard}>
                          <div style={styles.statusNumber}>{users.filter(u => getTokenCount(u) > 0 && getTokenCount(u) < 4000).length}</div>
                          <div style={styles.statusLabel}>Active Usage</div>
                          <div style={styles.statusBar}>
                            <div style={{
                              ...styles.statusBarFill,
                              width: `${users.length > 0 ? (users.filter(u => getTokenCount(u) > 0 && getTokenCount(u) < 4000).length / users.filter(u => !u.isAdmin).length) * 100 : 0}%`,
                              backgroundColor: '#f59e0b'
                            }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Top Users by Token Usage */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>Top Users by Token Usage</h3>
                    <div style={styles.topUsersContainer}>
                      {users.filter(u => !u.isAdmin && getTokenCount(u) > 0)
                        .sort((a, b) => getTokenCount(b) - getTokenCount(a))
                        .slice(0, 5).length > 0 ? (
                        <div style={styles.topUsersList}>
                          {users.filter(u => !u.isAdmin && getTokenCount(u) > 0)
                            .sort((a, b) => getTokenCount(b) - getTokenCount(a))
                            .slice(0, 5).map((user, index) => (
                            <div key={index} style={styles.topUserItem}>
                              <div style={styles.topUserRank}>#{index + 1}</div>
                              <div style={styles.topUserInfo}>
                                <div style={styles.topUserName}>{user.name}</div>
                                <div style={styles.topUserEmail}>{user.email}</div>
                              </div>
                              <div style={styles.topUserStats}>
                                <div style={styles.topUserTokens}>{getTokenCount(user).toLocaleString()}</div>
                                <div style={styles.topUserCost}>₹{(getTokenCount(user) * 0.00587).toFixed(2)}</div>
                                <div style={styles.topUserProgress}>
                                  <div style={{
                                    ...styles.topUserProgressFill,
                                    width: `${Math.min((getTokenCount(user) / 4000) * 100, 100)}%`,
                                    backgroundColor: getTokenCount(user) >= 4000 ? '#ef4444' :
                                                   getTokenCount(user) > 3000 ? '#f59e0b' : '#22c55e'
                                  }} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={styles.noData}>
                          <p>No token usage data available.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Monthly Usage Chart */}
                  <div style={styles.analyticsCard}>
                    <div style={styles.monthlyHeader}>
                      <h3 style={styles.cardTitle}>Monthly Token Usage Trends</h3>
                      <p style={styles.monthlySubtitle}>Track token consumption and revenue over time</p>
                    </div>
                    <div style={styles.monthlyContainer}>
                      {getMonthlyUsageChart().length > 0 ? (
                        <div style={styles.monthlyHorizontalChart}>
                          {getMonthlyUsageChart().map((month, index) => (
                            <div key={index} style={styles.monthlyHorizontalItem}>
                              <div style={styles.monthlyItemHeader}>
                                <div style={styles.monthlyLabel}>{month.month}</div>
                                <div style={styles.monthlyValue}>{month.tokens.toLocaleString()} tokens</div>
                              </div>
                              <div style={styles.monthlyHorizontalBar}>
                                <div
                                  style={{
                                    ...styles.monthlyHorizontalBarFill,
                                    width: `${Math.min((month.tokens / Math.max(...getMonthlyUsageChart().map(m => m.tokens), 1)) * 100, 100)}%`,
                                    backgroundColor: '#22c55e'
                                  }}
                                />
                              </div>
                              <div style={styles.monthlyStats}>
                                ₹{month.cost.toFixed(2)} • {month.users} users
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={styles.noData}>
                          <p>No monthly usage data available.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Top 5 States by Users */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>Top 5 States by Number of Users</h3>
                    <div style={styles.stateContainer}>
                      {getUsersByStateChart().length > 0 ? (
                        <div style={styles.stateChart}>
                          {getUsersByStateChart().map((state, index) => (
                            <div key={index} style={styles.stateItem}>
                              <div style={styles.stateRank}>#{index + 1}</div>
                              <div style={styles.stateInfo}>
                                <span style={styles.stateName}>{state.state}</span>
                                <span style={styles.stateCount}>{state.userCount} users ({state.activeUsers} active)</span>
                              </div>
                              <div style={styles.stateBar}>
                                <div
                                  style={{
                                    ...styles.stateBarFill,
                                    width: `${Math.min((state.userCount / Math.max(...getUsersByStateChart().map(s => s.userCount), 1)) * 100, 100)}%`,
                                    backgroundColor: '#22c55e'
                                  }}
                                />
                              </div>
                              <div style={styles.stateStats}>
                                <span>{state.totalTokens.toLocaleString()} tokens</span>
                                <span>₹{state.totalCost.toFixed(2)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={styles.noData}>
                          <p>No state data available.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* User Registration Trends */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>User Registration Trends (Last 7 Days)</h3>
                    <div style={styles.registrationTrendsContainer}>
                      {getUserRegistrationTrends().length > 0 ? (
                        <div style={styles.registrationChart}>
                          {getUserRegistrationTrends().map((day, index) => (
                            <div key={index} style={styles.registrationDay}>
                              <div style={styles.registrationNumber}>{day.registrations}</div>
                              <div style={styles.registrationBar}>
                                <div
                                  style={{
                                    ...styles.registrationBarFill,
                                    height: `${Math.max((day.registrations / Math.max(...getUserRegistrationTrends().map(d => d.registrations), 1)) * 100, 5)}%`,
                                    backgroundColor: '#22c55e'
                                  }}
                                />
                              </div>
                              <div style={styles.registrationLabel}>{day.day}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={styles.noData}>
                          <p>No registration data available for the last 7 days.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Token Usage Distribution */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>Token Usage Distribution</h3>
                    <div style={styles.tokenDistributionContainer}>
                      {getTokenUsageDistribution().length > 0 ? (
                        <div style={styles.tokenDistributionChart}>
                          {getTokenUsageDistribution().map((range, index) => (
                            <div key={index} style={styles.tokenDistributionItem}>
                              <div style={styles.tokenDistributionLabel}>
                                <div style={{
                                  ...styles.tokenDistributionColor,
                                  backgroundColor: range.color
                                }}></div>
                                <span>{range.label}</span>
                              </div>
                              <div style={styles.tokenDistributionBar}>
                                <div
                                  style={{
                                    ...styles.tokenDistributionBarFill,
                                    width: `${Math.max((range.count / Math.max(...getTokenUsageDistribution().map(r => r.count), 1)) * 100, 5)}%`,
                                    backgroundColor: range.color
                                  }}
                                />
                              </div>
                              <div style={styles.tokenDistributionCount}>{range.count} users</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={styles.noData}>
                          <p>No token usage data available.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Platform Statistics */}
                  <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>Platform Statistics</h3>
                    <div style={styles.quickStats}>
                      <div style={styles.quickStat}>
                        <span style={styles.quickStatLabel}>Total Sessions</span>
                        <span style={styles.quickStatValue}>{analytics.overallStats?.totalSessions || 0}</span>
                      </div>
                      <div style={styles.quickStat}>
                        <span style={styles.quickStatLabel}>Avg Session Duration</span>
                        <span style={styles.quickStatValue}>{analytics.overallStats?.avgSessionDuration?.toFixed(1) || 0}min</span>
                      </div>
                      <div style={styles.quickStat}>
                        <span style={styles.quickStatLabel}>Revenue per User</span>
                        <span style={styles.quickStatValue}>₹{users.length > 0 ? ((analytics.overallStats?.totalCost || 0) / users.length).toFixed(2) : '0.00'}</span>
                      </div>
                      <div style={styles.quickStat}>
                        <span style={styles.quickStatLabel}>Avg Tokens per User</span>
                        <span style={styles.quickStatValue}>{users.length > 0 ? Math.round((analytics.overallStats?.totalTokens || 0) / users.length) : 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={styles.noData}>
                  <h3>No Analytics Data</h3>
                  <p>Analytics data will appear here once users start using the platform.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div style={{
              ...styles.users,
              opacity: isVisible ? 1 : 0,
              transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
              transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.4s'
            }}>
              <div style={styles.sectionHeader}>
                <div style={styles.sectionHeaderLeft}>
                  <h2 style={styles.sectionTitle}>User Management</h2>
                  <button
                    className="create-user-btn"
                    style={styles.createUserBtn}
                    onClick={() => setShowCreateUser(true)}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                      <line x1="12" y1="8" x2="12" y2="16" stroke="currentColor" strokeWidth="2"/>
                      <line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" strokeWidth="2"/>
                    </svg>
                    Add New User
                  </button>
                </div>
              </div>

              {/* Search and Filter */}
              <div style={styles.userControls}>
                <div style={styles.searchContainer}>
                  <svg style={styles.searchIcon} width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2"/>
                    <path d="m21 21-4.35-4.35" stroke="currentColor" strokeWidth="2"/>
                  </svg>
                  <input
                    className="search-input"
                    type="text"
                    placeholder="Search users by name or email..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={styles.searchInput}
                  />
                </div>
                <div className="custom-filter-container" style={styles.customFilterContainer}>
                  <div
                    style={styles.customFilterButton}
                    onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                  >
                    <div style={styles.filterContent}>
                      <svg style={styles.filterIcon} width="18" height="18" viewBox="0 0 24 24" fill="none">
                        <path d="M22 3H2L10 12.46V19L14 21V12.46L22 3Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <span style={styles.filterText}>
                        {statusFilter === 'all' ? 'All Users' :
                         statusFilter === 'active' ? 'Active Users' : 'Inactive Users'}
                      </span>
                      <svg
                        style={{
                          ...styles.dropdownIcon,
                          transform: showFilterDropdown ? 'rotate(180deg)' : 'rotate(0deg)'
                        }}
                        width="16" height="16" viewBox="0 0 24 24" fill="none"
                      >
                        <path d="M6 9L12 15L18 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>
                  </div>

                  {showFilterDropdown && (
                    <div style={styles.customDropdown}>
                      <div
                        className={`dropdown-option ${statusFilter === 'all' ? 'dropdown-option-active' : ''}`}
                        style={{
                          ...styles.dropdownOption,
                          ...(statusFilter === 'all' ? styles.dropdownOptionActive : {})
                        }}
                        onClick={() => {
                          setStatusFilter('all');
                          setShowFilterDropdown(false);
                        }}
                      >
                        <div style={{
                          ...styles.optionIndicator,
                          opacity: statusFilter === 'all' ? 1 : 0
                        }}></div>
                        <span>All Users</span>
                        <div className="option-count" style={styles.optionCount}>
                          {users.filter(u => !u.isAdmin).length}
                        </div>
                      </div>
                      <div
                        className={`dropdown-option ${statusFilter === 'active' ? 'dropdown-option-active' : ''}`}
                        style={{
                          ...styles.dropdownOption,
                          ...(statusFilter === 'active' ? styles.dropdownOptionActive : {})
                        }}
                        onClick={() => {
                          setStatusFilter('active');
                          setShowFilterDropdown(false);
                        }}
                      >
                        <div style={{
                          ...styles.optionIndicator,
                          opacity: statusFilter === 'active' ? 1 : 0
                        }}></div>
                        <span>Active Users</span>
                        <div className="option-count" style={styles.optionCount}>
                          {users.filter(u => !u.isAdmin && u.isActive).length}
                        </div>
                      </div>
                      <div
                        className={`dropdown-option ${statusFilter === 'inactive' ? 'dropdown-option-active' : ''}`}
                        style={{
                          ...styles.dropdownOption,
                          ...(statusFilter === 'inactive' ? styles.dropdownOptionActive : {})
                        }}
                        onClick={() => {
                          setStatusFilter('inactive');
                          setShowFilterDropdown(false);
                        }}
                      >
                        <div style={{
                          ...styles.optionIndicator,
                          opacity: statusFilter === 'inactive' ? 1 : 0
                        }}></div>
                        <span>Inactive Users</span>
                        <div className="option-count" style={styles.optionCount}>
                          {users.filter(u => !u.isAdmin && !u.isActive).length}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Users Table */}
              <div style={styles.usersTable}>
                <div style={styles.tableHeader}>
                  <div style={styles.tableHeaderCell}>User</div>
                  <div style={styles.tableHeaderCell}>Contact</div>
                  <div style={styles.tableHeaderCell}>Location</div>
                  <div style={styles.tableHeaderCell}>Weekly Usage</div>
                  <div style={styles.tableHeaderCellCenter}>Plan</div>
                  <div style={styles.tableHeaderCellCenter}>Status</div>
                  <div style={styles.tableHeaderCellCenter}>Actions</div>
                </div>

                {filteredUsers.length > 0 ? (
                  filteredUsers.map((user, index) => (
                    <div
                      key={user.id}
                      className="table-row"
                      style={{
                        ...styles.tableRow,
                        animationDelay: `${index * 0.05}s`,
                        cursor: 'pointer'
                      }}
                      onClick={() => handleUserNameClick(user)}
                    >
                      <div style={styles.tableCell}>
                        <div style={styles.userInfo}>
                          <div style={styles.userAvatar}>
                            {user.name?.charAt(0).toUpperCase() || 'U'}
                          </div>
                          <div style={styles.userDetails}>
                            <div style={styles.userName}>
                              {user.name || 'Unknown'}
                            </div>
                            <span style={styles.userEmail}>{user.email}</span>
                          </div>
                        </div>
                      </div>
                      <div style={styles.tableCell}>
                        <span style={styles.userPhone}>{user.phone || 'N/A'}</span>
                      </div>
                      <div style={styles.tableCell}>
                        <span style={styles.userLocation}>
                          {user.city && user.state ? `${user.city}, ${user.state}` : 'N/A'}
                        </span>
                      </div>
                      <div style={styles.tableCell}>
                        <div style={styles.tokenUsage}>
                          <div style={styles.usageStats}>
                            <span style={styles.tokenCount}>{getWeeklyTokenCount(user)} tokens</span>
                            <span style={styles.minuteCount}>≈ {getMinutesFromTokens(getWeeklyTokenCount(user))} min</span>
                          </div>
                          <div style={styles.tokenBar}>
                            <div
                              style={{
                                ...styles.tokenBarFill,
                                width: `${Math.min(getWeeklyTokenCount(user) / 4000 * 100, 100)}%`,
                                backgroundColor: getWeeklyTokenCount(user) >= 4000 ? '#ef4444' :
                                                getWeeklyTokenCount(user) > 3000 ? '#f59e0b' : '#22c55e'
                              }}
                            />
                          </div>
                          <span style={styles.tokenLimit}>/ 4000 (this week)</span>
                        </div>
                      </div>
                      <div style={styles.tableCellCenter}>
                        <span style={styles.planBadge}>
                          {user.plan || 'free'}
                        </span>
                      </div>
                      <div style={styles.tableCellCenter}>
                        <span style={{
                          ...styles.statusBadge,
                          ...(user.isActive ? styles.statusActive : styles.statusInactive)
                        }}>
                          {user.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div style={styles.tableCellCenter}>
                        <button
                          className="action-btn"
                          style={{
                            ...styles.actionBtn,
                            ...(user.isActive ? styles.deactivateBtn : styles.activateBtn),
                            ...(user.isActive && getWeeklyTokenCount(user) >= 4000 ? styles.blockedBtn : {})
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleUserStatus(user);
                          }}
                          disabled={getWeeklyTokenCount(user) >= 4000 && !user.isActive}
                        >
                          {getWeeklyTokenCount(user) >= 4000 ?
                            (user.isActive ? 'Auto-Deactivate' : 'Weekly Limit Reached') :
                            (user.isActive ? 'Deactivate' : 'Activate')
                          }
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={styles.noUsers}>
                    <h3>No Users Found</h3>
                    <p>No users match your current search criteria.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {showCreateUser && (
        <div style={styles.modal} onClick={() => setShowCreateUser(false)}>
          <div className="modal-content" style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3>Create New User</h3>
              <button style={styles.closeBtn} onClick={() => setShowCreateUser(false)}>×</button>
            </div>

            {createUserError && <div style={styles.error}>{createUserError}</div>}
            {createUserSuccess && <div style={styles.success}>{createUserSuccess}</div>}

            <form onSubmit={handleCreateUser} style={styles.createUserForm}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Full Name</label>
                <input
                  type="text"
                  value={newUser.name}
                  onChange={(e) => setNewUser({...newUser, name: e.target.value})}
                  style={styles.input}
                  placeholder="Enter full name"
                  required
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Email Address</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                  style={styles.input}
                  placeholder="Enter email address"
                  required
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Phone Number</label>
                <input
                  type="tel"
                  value={newUser.phone}
                  onChange={handlePhoneChange}
                  style={styles.input}
                  placeholder="Enter phone number"
                  required
                />
              </div>

              <div style={styles.inputRow}>
                <div style={styles.inputGroup}>
                  <label style={styles.label}>City</label>
                  <input
                    type="text"
                    value={newUser.city}
                    onChange={(e) => setNewUser({...newUser, city: e.target.value})}
                    style={styles.input}
                    placeholder="Enter city"
                    required
                  />
                </div>

                <div style={styles.inputGroup}>
                  <label style={styles.label}>State</label>
                  <input
                    type="text"
                    value={newUser.state}
                    onChange={(e) => setNewUser({...newUser, state: e.target.value})}
                    style={styles.input}
                    placeholder="Enter state"
                    required
                  />
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Password</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                  style={styles.input}
                  placeholder="Enter password"
                  required
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" style={styles.cancelBtn} onClick={() => setShowCreateUser(false)}>
                  Cancel
                </button>
                <button type="submit" className="submit-btn" style={styles.submitBtn}>
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showConfirmModal && userToToggle && (
        <div style={styles.modal} onClick={() => setShowConfirmModal(false)}>
          <div className="modal-content" style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3>Confirm Action</h3>
              <button style={styles.closeBtn} onClick={() => setShowConfirmModal(false)}>×</button>
            </div>

            <div style={styles.confirmContent}>
              <p>Are you sure you want to {userToToggle.isActive ? 'deactivate' : 'activate'} this user?</p>
              <div style={styles.userDetails}>
                <div style={styles.confirmUserInfo}>
                  <strong>{userToToggle.name}</strong><br/>
                  {userToToggle.email}
                </div>
                <div style={styles.confirmTokenInfo}>
                  <div style={styles.confirmTokenRow}>
                    <span>Weekly Tokens Used:</span>
                    <span style={{
                      fontWeight: typography.fontWeight.bold,
                      color: getWeeklyTokenCount(userToToggle) >= 4000 ? '#ef4444' : '#22c55e'
                    }}>
                      {getWeeklyTokenCount(userToToggle)} / 4000
                    </span>
                  </div>
                  <div style={styles.confirmTokenRow}>
                    <span>Total Tokens (All Time):</span>
                    <span>{getTokenCount(userToToggle).toLocaleString()}</span>
                  </div>
                  <div style={styles.confirmTokenRow}>
                    <span>Weekly Cost:</span>
                    <span>₹{(getWeeklyTokenCount(userToToggle) * 0.00587).toFixed(4)}</span>
                  </div>
                  <div style={styles.confirmTokenRow}>
                    <span>Total Cost:</span>
                    <span>₹{(getTokenCount(userToToggle) * 0.00587).toFixed(2)}</span>
                  </div>
                  <div style={styles.confirmTokenRow}>
                    <span>Service Status:</span>
                    <span style={{
                      color: getWeeklyTokenCount(userToToggle) >= 4000 ? '#ef4444' : '#22c55e',
                      fontWeight: typography.fontWeight.semibold
                    }}>
                      {getWeeklyTokenCount(userToToggle) >= 4000 ? 'Blocked (Weekly Limit Reached)' : 'Available'}
                    </span>
                  </div>
                  {getWeeklyTokenCount(userToToggle) >= 4000 && (
                    <div style={styles.warningMessage}>
                      ⚠️ This user has reached the weekly token limit (4000 tokens) and will be automatically blocked from using the service until next week.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div style={styles.modalActions}>
              <button style={styles.cancelBtn} onClick={() => setShowConfirmModal(false)}>
                Cancel
              </button>
              <button style={styles.submitBtn} onClick={confirmToggleUserStatus}>
                {userToToggle.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUserDetails && selectedUser && (
        <div style={styles.modal} onClick={closeUserDetails}>
          <div className="modal-content user-details-modal" style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3>User Details</h3>
              <button style={styles.closeBtn} onClick={closeUserDetails}>×</button>
            </div>

            <div className="user-details-scroll-container" style={styles.userDetailsScrollContainer}>
              <div style={styles.userDetailsContent}>
              <div style={styles.userDetailSection}>
                <h4 style={styles.sectionTitle}>Personal Information</h4>
                <div style={styles.userDetailRow}>
                  <strong>Name:</strong> {selectedUser.name}
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Email:</strong> {selectedUser.email}
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Phone:</strong> {selectedUser.phone || 'N/A'}
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Location:</strong> {selectedUser.city && selectedUser.state ? `${selectedUser.city}, ${selectedUser.state}` : 'N/A'}
                </div>
              </div>

              <div style={styles.userDetailSection}>
                <h4 style={styles.sectionTitle}>Account Status</h4>
                <div style={styles.userDetailRow}>
                  <strong>Status:</strong>
                  <span style={{
                    ...styles.statusBadge,
                    ...(selectedUser.isActive ? styles.statusActive : styles.statusInactive),
                    marginLeft: spacing[2]
                  }}>
                    {selectedUser.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Created:</strong> {new Date(selectedUser.created_at).toLocaleDateString()}
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Source:</strong> {selectedUser.source || 'admin created'}
                </div>
                <div style={styles.userDetailRow}>
                  <strong>Plan:</strong>
                  <span style={styles.planBadge}>
                    {selectedUser.plan || 'free'}
                  </span>
                </div>
                <div style={styles.userDetailRow}>
                  <strong>User ID:</strong> {selectedUser.id}
                </div>
              </div>

              <div style={styles.userDetailSection}>
                <h4 style={styles.sectionTitle}>Token Usage & Billing</h4>

                {/* Weekly Token Usage */}
                <div style={styles.tokenSubSection}>
                  <h5 style={styles.subSectionTitle}>This Week's Usage</h5>
                  <div style={styles.userDetailRow}>
                    <strong>Weekly Tokens:</strong> {getWeeklyTokenCount(selectedUser)} / 4000
                  </div>
                  <div style={styles.tokenProgressContainer}>
                    <div style={styles.tokenProgressBar}>
                      <div
                        style={{
                          ...styles.tokenProgressFill,
                          width: `${Math.min(getWeeklyTokenCount(selectedUser) / 4000 * 100, 100)}%`,
                          backgroundColor: getWeeklyTokenCount(selectedUser) >= 4000 ? '#ef4444' :
                                          getWeeklyTokenCount(selectedUser) > 3000 ? '#f59e0b' : '#22c55e'
                        }}
                      />
                    </div>
                    <span style={styles.tokenProgressText}>
                      {(getWeeklyTokenCount(selectedUser) / 4000 * 100).toFixed(1)}% of weekly limit
                    </span>
                  </div>
                  <div style={styles.userDetailRow}>
                    <strong>Remaining This Week:</strong> {Math.max(0, 4000 - getWeeklyTokenCount(selectedUser))}
                  </div>
                  <div style={styles.userDetailRow}>
                    <strong>Weekly Cost:</strong> ₹{(getWeeklyTokenCount(selectedUser) * 0.00587).toFixed(4)}
                  </div>
                  <div style={styles.userDetailRow}>
                    <strong>Service Access:</strong>
                    <span style={{
                      color: getWeeklyTokenCount(selectedUser) >= 4000 ? '#ef4444' : '#22c55e',
                      fontWeight: typography.fontWeight.semibold,
                      marginLeft: spacing[2]
                    }}>
                      {getWeeklyTokenCount(selectedUser) >= 4000 ? 'Blocked (Weekly limit reached)' : 'Available'}
                    </span>
                  </div>
                </div>

                {/* Total Token Usage */}
                <div style={styles.tokenSubSection}>
                  <h5 style={styles.subSectionTitle}>Total Usage (All Time)</h5>
                  <div style={styles.userDetailRow}>
                    <strong>Total Tokens Used:</strong> {getTokenCount(selectedUser).toLocaleString()}
                  </div>
                  <div style={styles.userDetailRow}>
                    <strong>Total Cost:</strong> ₹{(getTokenCount(selectedUser) * 0.00587).toFixed(2)}
                  </div>
                  <div style={styles.userDetailRow}>
                    <strong>Account Created:</strong> {selectedUser.created_at ? new Date(selectedUser.created_at).toLocaleDateString() : 'N/A'}
                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Modern Styles with Glass Morphism and Animations
const styles = {
  appContainer: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    fontFamily: typography.fontFamily.primary,
    position: 'relative',
    overflow: 'hidden',
  },

  loadingContainer: {
    minHeight: '100vh',
    background: colors.gradients.primary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },

  loadingContent: {
    textAlign: 'center',
    color: colors.neutral[50],
  },

  loadingSpinner: {
    width: '60px',
    height: '60px',
    border: '4px solid rgba(255, 255, 255, 0.3)',
    borderTop: '4px solid white',
    borderRadius: borderRadius.full,
    animation: 'spin 1s linear infinite',
    margin: '0 auto 2rem',
  },

  loadingTitle: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    marginBottom: spacing[2],
  },

  loadingText: {
    fontSize: typography.fontSize.base,
    opacity: 0.8,
  },

  sidebar: {
    width: '280px',
    background: '#ffffff',
    borderRight: `1px solid ${colors.neutral[200]}`,
    display: 'flex',
    flexDirection: 'column',
    position: 'fixed',
    top: 0,
    left: 0,
    height: '100vh',
    zIndex: 10,
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
  },

  sidebarHeader: {
    padding: spacing[6],
    borderBottom: `1px solid ${colors.neutral[200]}`,
  },

  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
  },

  logoIcon: {
    width: '48px',
    height: '48px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.xl,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    boxShadow: shadows.green.md,
  },

  logoText: {
    display: 'flex',
    flexDirection: 'column',
  },

  logoTitle: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[900],
    lineHeight: typography.lineHeight.tight,
  },

  logoSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[500],
    fontWeight: typography.fontWeight.medium,
  },

  navigation: {
    flex: 1,
    padding: spacing[4],
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
  },

  navItem: {
    ...components.nav.item,
    position: 'relative',
    animation: 'slideInLeft 0.6s cubic-bezier(0.4, 0, 0.2, 1) both',
  },

  navItemActive: {
    ...components.nav.itemActive,
    background: colors.gradients.light,
    boxShadow: shadows.elevation[1],
  },

  navText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
  },

  navIndicator: {
    position: 'absolute',
    right: spacing[2],
    top: '50%',
    transform: 'translateY(-50%)',
    width: '4px',
    height: '20px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.full,
  },

  sidebarFooter: {
    padding: spacing[4],
    borderTop: `1px solid ${colors.neutral[200]}`,
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  adminInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    background: colors.gradients.light,
    borderRadius: borderRadius.xl,
    border: `1px solid ${colors.neutral[200]}`,
  },

  adminAvatar: {
    width: '40px',
    height: '40px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
  },

  adminDetails: {
    display: 'flex',
    flexDirection: 'column',
  },

  adminName: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[900],
  },

  adminRole: {
    fontSize: typography.fontSize.xs,
    color: colors.neutral[500],
    fontWeight: typography.fontWeight.medium,
  },

  logoutBtn: {
    ...components.button.ghost,
    justifyContent: 'flex-start',
    gap: spacing[3],
    color: colors.error[600],
    '&:hover': {
      backgroundColor: colors.error[50],
      color: colors.error[700],
    },
  },

  mainContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    marginLeft: '280px',
    overflow: 'hidden',
  },

  contentHeader: {
    padding: `${spacing[6]} ${spacing[8]}`,
    background: '#ffffff',
    borderBottom: `1px solid ${colors.neutral[200]}`,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  headerContent: {
    display: 'flex',
    flexDirection: 'column',
  },

  welcomeTitle: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#1f2937',
    marginBottom: spacing[1],
  },

  welcomeSubtitle: {
    fontSize: typography.fontSize.base,
    color: '#6b7280',
    fontWeight: typography.fontWeight.medium,
  },

  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
  },

  dateTime: {
    padding: `${spacing[2]} ${spacing[4]}`,
    background: colors.gradients.light,
    borderRadius: borderRadius.xl,
    border: `1px solid ${colors.neutral[200]}`,
  },

  currentDate: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[700],
    fontWeight: typography.fontWeight.medium,
  },

  contentBody: {
    flex: 1,
    padding: spacing[8],
    overflow: 'auto',
    background: `
      radial-gradient(circle at 20% 80%, rgba(34, 197, 94, 0.05) 0%, transparent 50%),
      radial-gradient(circle at 80% 20%, rgba(16, 185, 129, 0.05) 0%, transparent 50%),
      radial-gradient(circle at 40% 40%, rgba(20, 184, 166, 0.05) 0%, transparent 50%)
    `,
  },

  overview: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[8],
  },

  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: spacing[6],
  },

  statCard: {
    background: '#ffffff',
    borderRadius: borderRadius['2xl'],
    padding: spacing[6],
    border: `1px solid ${colors.neutral[200]}`,
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.2s ease',
    animation: 'slideInUp 0.6s cubic-bezier(0.4, 0, 0.2, 1) both',
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
    '&:hover': {
      transform: 'translateY(-4px)',
      boxShadow: '0 10px 25px -3px rgba(0, 0, 0, 0.1)',
    },
  },

  statCardContent: {
    position: 'relative',
    zIndex: 2,
  },

  statHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[4],
  },

  statIcon: {
    width: '56px',
    height: '56px',
    borderRadius: borderRadius.xl,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: typography.fontSize['2xl'],
    color: colors.neutral[50],
    boxShadow: shadows.elevation[2],
  },

  statTrend: {
    padding: spacing[2],
    background: colors.success[50],
    borderRadius: borderRadius.lg,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  statContent: {
    display: 'flex',
    flexDirection: 'column',
  },

  statLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[600],
    marginBottom: spacing[1],
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },

  statValue: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[900],
    lineHeight: typography.lineHeight.tight,
  },

  statGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '4px',
    opacity: 0.6,
  },

  // Analytics styles
  analytics: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[8],
  },

  sectionHeader: {
    marginBottom: spacing[6],
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  sectionHeaderLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
  },

  sectionHeaderRight: {
    display: 'flex',
    alignItems: 'center',
  },

  sectionTitle: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[900],
    marginBottom: spacing[2],
  },

  sectionSubtitle: {
    fontSize: typography.fontSize.base,
    color: colors.neutral[600],
    fontWeight: typography.fontWeight.medium,
  },

  analyticsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
    gap: spacing[6],
  },

  analyticsCard: {
    background: '#ffffff',
    borderRadius: borderRadius['2xl'],
    padding: spacing[6],
    border: `1px solid ${colors.neutral[200]}`,
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
  },

  cardTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[900],
    marginBottom: spacing[4],
  },

  quickStats: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  quickStat: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3],
    background: colors.gradients.light,
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  quickStatLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[600],
    fontWeight: typography.fontWeight.medium,
  },

  quickStatValue: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[900],
  },

  chartPlaceholder: {
    position: 'relative',
    height: '200px',
    background: colors.gradients.light,
    borderRadius: borderRadius.xl,
    border: `1px solid ${colors.neutral[200]}`,
    overflow: 'hidden',
  },

  chartOverlay: {
    position: 'absolute',
    top: spacing[4],
    left: spacing[4],
    display: 'flex',
    flexDirection: 'column',
  },

  chartLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[600],
    fontWeight: typography.fontWeight.medium,
  },

  chartValue: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.success[600],
  },

  // Burn rate styles
  burnRateContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[6],
  },

  burnRateDisplay: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },

  burnRateNumber: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#1f2937',
  },

  burnRateLabel: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    fontWeight: typography.fontWeight.medium,
  },

  burnRateChart: {
    display: 'flex',
    alignItems: 'end',
    gap: '2px',
    height: '60px',
    flex: 1,
  },

  burnRateBar: {
    width: '8px',
    backgroundColor: '#22c55e',
    borderRadius: '2px',
    transition: 'height 0.3s ease',
    minHeight: '2px',
  },

  // User activity styles
  userActivityContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  activityStat: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  activityLabel: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    fontWeight: typography.fontWeight.medium,
  },

  activityValue: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#1f2937',
  },

  activityChart: {
    marginTop: spacing[2],
  },

  activityBar: {
    width: '100%',
    height: '8px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  activityBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  // Revenue styles
  revenueContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  revenueDisplay: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },

  revenueAmount: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#1f2937',
  },

  revenueLabel: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    fontWeight: typography.fontWeight.medium,
  },

  // Token overview styles
  tokenOverviewContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[6],
  },

  tokenOverviewStats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
    gap: spacing[4],
  },

  tokenStat: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: spacing[4],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  tokenStatValue: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#111827',
  },

  tokenStatLabel: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: spacing[1],
  },

  chartTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  distributionBars: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
  },

  distributionBar: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
  },

  distributionLabel: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    minWidth: '80px',
  },

  distributionBarContainer: {
    flex: 1,
    height: '8px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  distributionBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  distributionCount: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
    minWidth: '30px',
    textAlign: 'right',
  },

  // Status analysis styles
  statusAnalysisContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  statusGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: spacing[4],
  },

  statusCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: spacing[4],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  statusNumber: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#111827',
  },

  statusLabel: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: spacing[1],
    marginBottom: spacing[2],
  },

  statusBar: {
    width: '100%',
    height: '4px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  statusBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  // Top users styles
  topUsersContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  topUsersList: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  topUserItem: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  topUserRank: {
    width: '32px',
    height: '32px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },

  topUserInfo: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },

  topUserName: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  topUserEmail: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  topUserStats: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: spacing[1],
  },

  topUserTokens: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: '#111827',
  },

  topUserCost: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  topUserProgress: {
    width: '80px',
    height: '4px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  topUserProgressFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  // Activity timeline styles
  activityContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  activityList: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  activityItem: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  activityRank: {
    width: '32px',
    height: '32px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },

  activityUser: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[1],
  },

  activityName: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[2],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  activityStatus: {
    padding: `${spacing[1]} ${spacing[2]}`,
    borderRadius: borderRadius.sm,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[50],
    textTransform: 'uppercase',
  },

  activityMeta: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  activityStats: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: spacing[1],
  },

  activityTokens: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  activityCost: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  // Efficiency analysis styles
  efficiencyContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  efficiencyList: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  efficiencyItem: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[3],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  efficiencyRank: {
    width: '28px',
    height: '28px',
    background: colors.gradients.secondary,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },

  efficiencyUser: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },

  efficiencyName: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  efficiencyScore: {
    fontSize: typography.fontSize.xs,
    color: '#22c55e',
    fontWeight: typography.fontWeight.medium,
  },

  efficiencyStats: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  },

  efficiencyTokens: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  efficiencyCost: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  // Monthly usage styles
  monthlyHeader: {
    marginBottom: spacing[4],
  },

  monthlySubtitle: {
    fontSize: typography.fontSize.sm,
    color: '#6b7280',
    margin: 0,
    marginTop: spacing[1],
  },

  monthlyContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  monthlyHorizontalChart: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  monthlyHorizontalItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
    padding: spacing[4],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  monthlyItemHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  monthlyLabel: {
    fontSize: typography.fontSize.sm,
    color: '#111827',
    fontWeight: typography.fontWeight.semibold,
  },

  monthlyValue: {
    fontSize: typography.fontSize.sm,
    color: '#22c55e',
    fontWeight: typography.fontWeight.bold,
  },

  monthlyHorizontalBar: {
    width: '100%',
    height: '8px',
    backgroundColor: '#e5e7eb',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  monthlyHorizontalBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
    minWidth: '2px',
  },

  monthlyStats: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
    fontWeight: typography.fontWeight.medium,
  },

  // State chart styles
  stateContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  stateChart: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  stateItem: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[3],
    background: '#f8fafc',
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  stateRank: {
    width: '28px',
    height: '28px',
    background: colors.gradients.accent,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },

  stateInfo: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },

  stateName: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  stateCount: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  stateBar: {
    width: '100px',
    height: '6px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
    margin: `0 ${spacing[4]}`,
  },

  stateBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  stateStats: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
  },

  // Registration Trends Chart Styles
  registrationTrendsContainer: {
    padding: spacing[4],
  },

  registrationChart: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: '200px',
    gap: spacing[2],
  },

  registrationDay: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    flex: 1,
    height: '100%',
  },

  registrationBar: {
    flex: 1,
    width: '100%',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginBottom: spacing[2],
  },

  registrationBarFill: {
    width: '60%',
    backgroundColor: '#22c55e',
    borderRadius: borderRadius.sm,
    minHeight: '4px',
    transition: 'height 0.3s ease',
  },

  registrationNumber: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#22c55e',
    marginBottom: spacing[2],
    textAlign: 'center',
  },

  registrationLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    color: colors.neutral[600],
    marginTop: spacing[2],
    textAlign: 'center',
  },

  // Token Distribution Chart Styles
  tokenDistributionContainer: {
    padding: spacing[4],
  },

  tokenDistributionChart: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  tokenDistributionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
  },

  tokenDistributionLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[2],
    minWidth: '140px',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    color: colors.neutral[700],
  },

  tokenDistributionColor: {
    width: '12px',
    height: '12px',
    borderRadius: borderRadius.full,
  },

  tokenDistributionBar: {
    flex: 1,
    height: '20px',
    backgroundColor: colors.neutral[100],
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
  },

  tokenDistributionBarFill: {
    height: '100%',
    borderRadius: borderRadius.sm,
    transition: 'width 0.3s ease',
  },

  tokenDistributionCount: {
    minWidth: '80px',
    textAlign: 'right',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[900],
  },

  // Users styles
  users: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[6],
  },

  createUserBtn: {
    ...components.button.primary,
    display: 'flex',
    alignItems: 'center',
    gap: spacing[2],
  },

  userControls: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[6],
    gap: spacing[4],
  },

  searchContainer: {
    position: 'relative',
    flex: 1,
    maxWidth: '400px',
  },

  searchIcon: {
    position: 'absolute',
    left: spacing[3],
    top: '50%',
    transform: 'translateY(-50%)',
    color: colors.neutral[400],
    pointerEvents: 'none',
  },

  searchInput: {
    ...components.input.default,
    paddingLeft: spacing[10],
    width: '100%',
  },

  customFilterContainer: {
    position: 'relative',
    display: 'inline-block',
  },

  customFilterButton: {
    background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
    border: 'none',
    borderRadius: borderRadius.xl,
    padding: `${spacing[3]} ${spacing[4]}`,
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    boxShadow: '0 4px 12px rgba(34, 197, 94, 0.3)',
    minWidth: '160px',
    '&:hover': {
      transform: 'translateY(-2px)',
      boxShadow: '0 8px 20px rgba(34, 197, 94, 0.4)',
    },
  },

  filterContent: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[2],
    justifyContent: 'space-between',
  },

  filterIcon: {
    color: 'white',
    flexShrink: 0,
  },

  filterText: {
    color: 'white',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    flex: 1,
    textAlign: 'left',
  },

  dropdownIcon: {
    color: 'white',
    flexShrink: 0,
    transition: 'transform 0.3s ease',
  },

  customDropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    background: 'white',
    borderRadius: borderRadius.lg,
    boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)',
    border: '1px solid rgba(34, 197, 94, 0.2)',
    marginTop: spacing[2],
    overflow: 'hidden',
    zIndex: 1000,
    animation: 'slideDown 0.2s ease-out',
  },

  dropdownOption: {
    padding: `${spacing[3]} ${spacing[4]}`,
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    color: '#374151',
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
    position: 'relative',
    borderLeft: '3px solid transparent',
    '&:hover': {
      backgroundColor: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
      color: '#15803d',
      borderLeftColor: '#22c55e',
      transform: 'translateX(4px)',
      boxShadow: '0 2px 8px rgba(34, 197, 94, 0.15)',
    },
  },

  dropdownOptionActive: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontWeight: typography.fontWeight.bold,
    borderLeftColor: '#22c55e',
    boxShadow: '0 2px 8px rgba(34, 197, 94, 0.2)',
  },

  optionIndicator: {
    width: '10px',
    height: '10px',
    borderRadius: borderRadius.full,
    backgroundColor: '#22c55e',
    opacity: 0,
    transition: 'all 0.3s ease',
    boxShadow: '0 0 0 2px rgba(34, 197, 94, 0.2)',
    flexShrink: 0,
  },

  optionCount: {
    marginLeft: 'auto',
    backgroundColor: '#22c55e',
    color: 'white',
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    padding: `${spacing[1]} ${spacing[2]}`,
    borderRadius: borderRadius.full,
    minWidth: '20px',
    textAlign: 'center',
    transition: 'all 0.3s ease',
  },

  usersTable: {
    background: '#ffffff',
    borderRadius: borderRadius['2xl'],
    border: `1px solid ${colors.neutral[200]}`,
    overflow: 'hidden',
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
  },

  tableHeader: {
    display: 'grid',
    gridTemplateColumns: '1.8fr 1fr 0.8fr 1fr 0.6fr 0.8fr 1fr',
    gap: spacing[3],
    padding: spacing[4],
    background: '#f8fafc',
    borderBottom: `1px solid ${colors.neutral[200]}`,
    alignItems: 'center',
  },

  tableHeaderCell: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
    display: 'flex',
    alignItems: 'center',
  },

  tableHeaderFilter: {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: spacing[2],
  },

  tableHeaderCellCenter: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  tableRow: {
    display: 'grid',
    gridTemplateColumns: '1.8fr 1fr 0.8fr 1fr 0.6fr 0.8fr 1fr',
    gap: spacing[3],
    padding: spacing[4],
    borderBottom: `1px solid ${colors.neutral[100]}`,
    transition: 'all 0.2s ease',
    animation: 'slideInUp 0.6s cubic-bezier(0.4, 0, 0.2, 1) both',
    cursor: 'pointer',
    alignItems: 'center',
    '&:hover': {
      backgroundColor: '#e5e7eb',
      transform: 'translateX(4px)',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
    },
  },

  tableCell: {
    display: 'flex',
    alignItems: 'center',
    fontSize: typography.fontSize.sm,
    color: '#374151',
  },

  tableCellCenter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: typography.fontSize.sm,
    color: '#374151',
  },

  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
  },

  userAvatar: {
    width: '40px',
    height: '40px',
    background: colors.gradients.primary,
    borderRadius: borderRadius.full,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: colors.neutral[50],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },

  userDetails: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[1],
  },

  userName: {
    color: '#111827',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    lineHeight: typography.lineHeight.tight,
  },

  userEmail: {
    fontSize: typography.fontSize.xs,
    color: colors.neutral[500],
  },

  // Token usage styles
  tokenUsage: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[1],
  },

  usageStats: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[1],
    marginBottom: spacing[2],
  },

  tokenCount: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
  },

  minuteCount: {
    fontSize: typography.fontSize.xs,
    color: '#6b7280',
    fontStyle: 'italic',
  },

  tokenBar: {
    width: '100%',
    height: '4px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  tokenBarFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  tokenLimit: {
    fontSize: typography.fontSize.xs,
    color: colors.neutral[500],
  },

  userPhone: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[600],
  },

  userLocation: {
    fontSize: typography.fontSize.sm,
    color: colors.neutral[600],
  },

  statusContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[1],
  },

  statusBadge: {
    padding: `${spacing[1]} ${spacing[3]}`,
    borderRadius: borderRadius.full,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },

  planBadge: {
    padding: `${spacing[1]} ${spacing[3]}`,
    borderRadius: borderRadius.full,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    textTransform: 'capitalize',
    backgroundColor: colors.primary[100],
    color: colors.primary[700],
    border: `1px solid ${colors.primary[200]}`,
  },

  statusActive: {
    background: colors.success[100],
    color: colors.success[700],
  },

  statusInactive: {
    background: colors.neutral[100],
    color: colors.neutral[600],
  },

  limitBadge: {
    padding: `${spacing[1]} ${spacing[2]}`,
    borderRadius: borderRadius.sm,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
    background: colors.error[100],
    color: colors.error[700],
    textAlign: 'center',
  },

  actionBtn: {
    padding: `${spacing[2]} ${spacing[4]}`,
    borderRadius: borderRadius.lg,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
    border: 'none',
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
  },

  activateBtn: {
    background: colors.success[100],
    color: colors.success[700],
    '&:hover': {
      background: colors.success[200],
    },
  },

  deactivateBtn: {
    background: colors.error[100],
    color: colors.error[700],
    '&:hover': {
      background: colors.error[200],
    },
  },

  blockedBtn: {
    background: colors.neutral[200],
    color: colors.neutral[500],
    cursor: 'not-allowed',
    '&:hover': {
      background: colors.neutral[200],
      transform: 'none',
    },
  },

  // Modal styles
  modal: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    backdropFilter: 'blur(4px)',
  },

  modalContent: {
    background: 'rgba(255, 255, 255, 0.98)',
    backdropFilter: 'blur(20px)',
    borderRadius: borderRadius['2xl'],
    padding: 0,
    width: '90%',
    maxWidth: '600px',
    maxHeight: '90vh',
    overflow: 'hidden',
    boxShadow: shadows.elevation[4],
    border: `1px solid ${colors.neutral[200]}`,
    display: 'flex',
    flexDirection: 'column',
  },

  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[6],
    borderBottom: `1px solid ${colors.neutral[200]}`,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    position: 'sticky',
    top: 0,
    zIndex: 10,
  },

  userDetailsScrollContainer: {
    flex: 1,
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollBehavior: 'smooth',
    WebkitOverflowScrolling: 'touch',
    scrollbarWidth: 'thin',
    scrollbarColor: `${colors.neutral[300]} transparent`,
    padding: spacing[6],
    paddingTop: spacing[4],
    willChange: 'scroll-position',
    transform: 'translateZ(0)',
  },



  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: typography.fontSize['2xl'],
    cursor: 'pointer',
    color: colors.neutral[500],
    padding: spacing[1],
    borderRadius: borderRadius.md,
    transition: 'all 0.2s ease',
    '&:hover': {
      color: colors.neutral[700],
      background: colors.neutral[100],
    },
  },

  createUserForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
    padding: spacing[6],
    paddingBottom: spacing[8],
    maxHeight: '80vh',
    overflowY: 'auto',
  },

  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
  },

  inputRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: spacing[4],
  },

  label: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[700],
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },

  input: {
    ...components.input.default,
  },

  modalActions: {
    display: 'flex',
    gap: spacing[3],
    justifyContent: 'flex-end',
    marginTop: spacing[6],
    padding: spacing[6],
    paddingTop: spacing[4],
    borderTop: `1px solid ${colors.neutral[200]}`,
    backgroundColor: colors.neutral[50],
    position: 'sticky',
    bottom: 0,
  },

  submitBtn: {
    ...components.button.primary,
  },

  cancelBtn: {
    ...components.button.secondary,
  },

  error: {
    background: colors.error[50],
    color: colors.error[700],
    padding: spacing[3],
    borderRadius: borderRadius.lg,
    marginBottom: spacing[4],
    border: `1px solid ${colors.error[200]}`,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },

  success: {
    background: colors.success[50],
    color: colors.success[700],
    padding: spacing[3],
    borderRadius: borderRadius.lg,
    marginBottom: spacing[4],
    border: `1px solid ${colors.success[200]}`,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },

  confirmContent: {
    padding: spacing[6],
    paddingBottom: spacing[4],
  },

  confirmUserInfo: {
    fontSize: typography.fontSize.sm,
  },

  confirmTokenInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
  },

  confirmTokenRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: typography.fontSize.sm,
  },

  warningMessage: {
    padding: spacing[3],
    background: colors.error[50],
    border: `1px solid ${colors.error[200]}`,
    borderRadius: borderRadius.lg,
    fontSize: typography.fontSize.sm,
    color: colors.error[700],
    marginTop: spacing[2],
  },

  userDetailsContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[6],
  },

  userDetailSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[3],
  },

  tokenSubSection: {
    marginBottom: spacing[4],
    padding: spacing[4],
    background: 'rgba(255, 255, 255, 0.7)',
    borderRadius: borderRadius.md,
    border: `1px solid ${colors.neutral[100]}`,
  },

  subSectionTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
    color: '#111827',
    marginBottom: spacing[3],
    paddingBottom: spacing[2],
    borderBottom: `1px solid ${colors.neutral[200]}`,
  },

  userDetailRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[4],
    background: colors.neutral[50],
    borderRadius: borderRadius.lg,
    fontSize: typography.fontSize.sm,
    border: `1px solid ${colors.neutral[200]}`,
    gap: spacing[3],
    marginBottom: spacing[2],
  },

  tokenProgressContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
    padding: spacing[3],
    background: colors.neutral[50],
    borderRadius: borderRadius.lg,
    border: `1px solid ${colors.neutral[200]}`,
  },

  tokenProgressBar: {
    width: '100%',
    height: '8px',
    backgroundColor: '#f3f4f6',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },

  tokenProgressFill: {
    height: '100%',
    borderRadius: borderRadius.full,
    transition: 'width 0.3s ease',
  },

  tokenProgressText: {
    fontSize: typography.fontSize.xs,
    color: colors.neutral[600],
    fontWeight: typography.fontWeight.medium,
  },

  // No data states
  noData: {
    textAlign: 'center',
    padding: spacing[12],
    color: colors.neutral[500],
  },

  noUsers: {
    textAlign: 'center',
    padding: spacing[12],
    color: colors.neutral[500],
    gridColumn: '1 / -1',
  },


};

export default ModernAdminDashboard;

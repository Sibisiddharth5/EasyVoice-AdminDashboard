import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { colors, typography, spacing, borderRadius, shadows, components, animations } from '../styles/theme';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import './Login.css';

function Login() {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const navigate = useNavigate();

  // Animation on mount
  useEffect(() => {
    setIsVisible(true);
  }, []);

  // Add green background class to body
  useEffect(() => {
    document.body.classList.add('login-page');
    return () => {
      document.body.classList.remove('login-page');
    };
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await axios.post(`${API_BASE_URL}${API_ENDPOINTS.auth.login}`, formData);

      console.log('Login response:', response.data); // Debug log

      if (response.data.success && response.data.token) {
        localStorage.setItem('token', response.data.token);
        localStorage.setItem('userId', response.data.userId || 'admin');
        localStorage.setItem('userName', response.data.name || formData.email);
        localStorage.setItem('isAdmin', response.data.isAdmin ? 'true' : 'false');

        // Small delay for better UX
        setTimeout(() => {
          navigate('/admin');
        }, 500);
      } else {
        // Show the error message from the backend
        setError(response.data.message || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      console.error('Login error:', err);
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError('Login failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      {/* Left Side - Branding */}
      <div style={{
        ...styles.leftSide,
        transform: isVisible ? 'translateX(0)' : 'translateX(-50px)',
        opacity: isVisible ? 1 : 0,
        transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)'
      }}>
        <div style={styles.brandingContent}>
          <div style={styles.logoSection}>
            <div style={styles.logoIcon}>
              <svg width="120" height="120" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 1L3 5V11C3 16.55 6.84 21.74 12 23C17.16 21.74 21 16.55 21 11V5L12 1Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M9 12L11 14L15 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <h1 style={styles.brandTitle}>EasyVoice</h1>
            <p style={styles.brandSubtitle}>Speech Flows into Text</p>
          </div>
        </div>
      </div>

      {/* Right Side - Login Form */}
      <div style={{
        ...styles.rightSide,
        transform: isVisible ? 'translateX(0)' : 'translateX(50px)',
        opacity: isVisible ? 1 : 0,
        transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.2s'
      }}>
        <div style={styles.formContainer}>
          <div style={styles.formHeader}>
            <h2 style={styles.formTitle}>Welcome Back</h2>
            <p style={styles.formSubtitle}>Sign in to access your admin dashboard</p>
          </div>

        {error && (
          <div style={{
            ...styles.error,
            animation: 'shake 0.5s ease-in-out'
          }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={styles.errorIcon}>
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
              <line x1="15" y1="9" x2="9" y2="15" stroke="currentColor" strokeWidth="2"/>
              <line x1="9" y1="9" x2="15" y2="15" stroke="currentColor" strokeWidth="2"/>
            </svg>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Username</label>
            <div style={styles.inputWrapper}>
              <svg style={styles.inputIcon} width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M4 4H20C21.1 4 22 4.9 22 6V18C22 19.1 21.1 20 20 20H4C2.9 20 2 19.1 2 18V6C2 4.9 2.9 4 4 4Z" stroke="currentColor" strokeWidth="2"/>
                <polyline points="22,6 12,13 2,6" stroke="currentColor" strokeWidth="2"/>
              </svg>
              <input
                className="login-input"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                style={styles.input}
              />
            </div>
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Password</label>
            <div style={styles.inputWrapper}>
              <svg style={styles.inputIcon} width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" stroke="currentColor" strokeWidth="2"/>
                <circle cx="12" cy="16" r="1" stroke="currentColor" strokeWidth="2"/>
                <path d="M7 11V7A5 5 0 0 1 17 7V11" stroke="currentColor" strokeWidth="2"/>
              </svg>
              <input
                className="login-input"
                type={showPassword ? "text" : "password"}
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                style={styles.passwordInput}
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={styles.passwordToggle}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  {showPassword ? (
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20C7 20 2.73 16.39 1 12A18.45 18.45 0 0 1 5.06 5.06M9.9 4.24A9.12 9.12 0 0 1 12 4C17 4 21.27 7.61 23 12A18.5 18.5 0 0 1 19.42 16.42M14.12 14.12A3 3 0 1 1 9.88 9.88M1 1L23 23" stroke="currentColor" strokeWidth="2"/>
                  ) : (
                    <path d="M1 12S5 4 12 4S23 12 23 12S19 20 12 20S1 12 1 12Z" stroke="currentColor" strokeWidth="2"/>
                  )}
                  <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                </svg>
              </button>
            </div>
          </div>

          <button
            className="login-submit-btn"
            type="submit"
            style={{
              ...styles.submitBtn,
              opacity: isLoading ? 0.7 : 1,
              cursor: isLoading ? 'not-allowed' : 'pointer'
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <div style={styles.loadingContainer}>
                <div style={styles.spinner}></div>
                Signing In...
              </div>
            ) : (
              <>
                <svg style={styles.buttonIcon} width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M15 3H19A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H15" stroke="currentColor" strokeWidth="2"/>
                  <polyline points="10,17 15,12 10,7" stroke="currentColor" strokeWidth="2"/>
                  <line x1="15" y1="12" x2="3" y2="12" stroke="currentColor" strokeWidth="2"/>
                </svg>
                Sign In
              </>
            )}
          </button>
        </form>

          {/* Footer */}
          <div style={styles.formFooter}>
            <p style={styles.footerText}>
              Secure admin access • EasyVoice Platform
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Modern Split-Screen Design with Green Theme
const styles = {
  container: {
    height: '100vh',
    display: 'flex',
    fontFamily: typography.fontFamily.primary,
    overflow: 'hidden',
  },

  leftSide: {
    flex: '1',
    background: 'linear-gradient(135deg, #15803d 0%, #22c55e 50%, #16a34a 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing[8],
    position: 'relative',
    '&::before': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: `
        radial-gradient(circle at 20% 20%, rgba(255,255,255,0.1) 0%, transparent 50%),
        radial-gradient(circle at 80% 80%, rgba(255,255,255,0.05) 0%, transparent 50%),
        linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.02) 50%, transparent 70%)
      `,
    },
  },

  rightSide: {
    flex: '1',
    background: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing[8],
    position: 'relative',
  },

  brandingContent: {
    textAlign: 'center',
    color: 'white',
    zIndex: 1,
    position: 'relative',
  },

  logoSection: {
    marginBottom: spacing[12],
  },

  formContainer: {
    width: '100%',
    maxWidth: '400px',
    padding: spacing[8],
    background: 'white',
    borderRadius: borderRadius['3xl'],
    boxShadow: `
      0 20px 25px -5px rgba(0, 0, 0, 0.1),
      0 10px 10px -5px rgba(0, 0, 0, 0.04),
      0 0 0 1px rgba(34, 197, 94, 0.05)
    `,
    border: '1px solid rgba(34, 197, 94, 0.1)',
  },

  logoIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '150px',
    height: '150px',
    background: 'rgba(255, 255, 255, 0.2)',
    backdropFilter: 'blur(10px)',
    borderRadius: borderRadius.full,
    color: 'white',
    marginBottom: spacing[8],
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    animation: 'float 3s ease-in-out infinite',
  },

  brandTitle: {
    fontSize: '6rem',
    fontWeight: typography.fontWeight.bold,
    color: 'white',
    marginBottom: spacing[4],
    fontFamily: typography.fontFamily.display,
    textShadow: '0 4px 8px rgba(0, 0, 0, 0.2)',
    letterSpacing: '-0.02em',
  },

  brandSubtitle: {
    fontSize: typography.fontSize['2xl'],
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: typography.fontWeight.medium,
    textShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
  },



  formHeader: {
    textAlign: 'center',
    marginBottom: spacing[8],
  },

  formTitle: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.neutral[900],
    marginBottom: spacing[2],
    fontFamily: typography.fontFamily.display,
  },

  formSubtitle: {
    fontSize: typography.fontSize.base,
    color: colors.neutral[600],
    fontWeight: typography.fontWeight.medium,
  },

  error: {
    background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
    color: colors.error[700],
    padding: spacing[4],
    borderRadius: borderRadius.xl,
    marginBottom: spacing[6],
    border: `2px solid ${colors.error[200]}`,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
    boxShadow: shadows.elevation[1],
  },

  errorIcon: {
    color: colors.error[500],
    flexShrink: 0,
  },

  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[4],
  },

  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing[2],
  },

  label: {
    fontWeight: typography.fontWeight.semibold,
    color: colors.neutral[700],
    fontSize: typography.fontSize.sm,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },

  inputWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },

  inputIcon: {
    position: 'absolute',
    left: spacing[4],
    color: colors.neutral[400],
    zIndex: 1,
    pointerEvents: 'none',
  },

  input: {
    ...components.input.default,
    paddingLeft: spacing[12],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    height: '36px',
    boxShadow: shadows.elevation[1],
    width: '100%',
    '&:focus': {
      borderColor: colors.primary[500],
      outline: 'none',
      boxShadow: `0 0 0 4px ${colors.primary[100]}, ${shadows.elevation[2]}`,
      transform: 'translateY(-1px)',
    },
  },

  passwordInput: {
    ...components.input.default,
    paddingLeft: spacing[12],
    paddingRight: spacing[14],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    height: '36px',
    boxShadow: shadows.elevation[1],
    width: '100%',
  },

  passwordToggle: {
    position: 'absolute',
    right: spacing[4],
    background: 'none',
    border: 'none',
    color: colors.neutral[500],
    cursor: 'pointer',
    padding: spacing[2],
    borderRadius: borderRadius.md,
    transition: 'all 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    '&:hover': {
      color: colors.primary[600],
      backgroundColor: colors.primary[50],
    },
  },

  submitBtn: {
    background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
    color: 'white',
    border: 'none',
    borderRadius: borderRadius.xl,
    padding: `${spacing[4]} ${spacing[6]}`,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    boxShadow: '0 10px 25px rgba(34, 197, 94, 0.3)',
    marginTop: spacing[6],
    height: '56px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[3],
    position: 'relative',
    overflow: 'hidden',
    '&:hover': {
      transform: 'translateY(-2px)',
      boxShadow: '0 15px 35px rgba(34, 197, 94, 0.4)',
    },
    '&:active': {
      transform: 'translateY(0)',
    },
  },

  buttonIcon: {
    transition: 'transform 0.3s ease',
  },

  loadingContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[3],
  },

  spinner: {
    width: '20px',
    height: '20px',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderTop: '2px solid white',
    borderRadius: borderRadius.full,
    animation: 'spin 1s linear infinite',
  },

  formFooter: {
    textAlign: 'center',
    marginTop: spacing[8],
    paddingTop: spacing[6],
    borderTop: `1px solid ${colors.neutral[200]}`,
  },

  footerText: {
    color: colors.neutral[500],
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
};

export default Login;

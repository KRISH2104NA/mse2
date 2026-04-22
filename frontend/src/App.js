import './App.css';
import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://mse2.onrender.com';

const CATEGORIES = ['Food', 'Travel', 'Bills', 'Entertainment', 'Other'];

const defaultExpenseForm = {
  title: '',
  amount: '',
  category: 'Food',
  date: '',
  note: ''
};

const initialAuthForm = {
  name: '',
  email: '',
  password: ''
};

const formatDateForInput = (value) => {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value || 0));

function App() {
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState(initialAuthForm);
  const [authLoading, setAuthLoading] = useState(false);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [expenseLoading, setExpenseLoading] = useState(false);
  const [token, setToken] = useState(localStorage.getItem('mse2_token') || '');
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('mse2_user');
    if (!saved) return null;
    try {
      return JSON.parse(saved);
    } catch (error) {
      return null;
    }
  });
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [expenseForm, setExpenseForm] = useState(defaultExpenseForm);
  const [editForm, setEditForm] = useState(defaultExpenseForm);
  const [editingExpenseId, setEditingExpenseId] = useState('');
  const [filters, setFilters] = useState({
    category: '',
    startDate: '',
    endDate: ''
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isLoggedIn = Boolean(token);

  const apiRequest = async (path, options = {}) => {
    const { method = 'GET', body, authToken, query } = options;
    const url = new URL(path, API_BASE_URL);

    if (query) {
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, value);
        }
      });
    }

    const response = await fetch(url.toString(), {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.message || `Request failed with ${response.status}`);
    }

    return payload;
  };

  const clearSession = () => {
    setToken('');
    setUser(null);
    setExpenses([]);
    setSummary([]);
    setGrandTotal(0);
    localStorage.removeItem('mse2_token');
    localStorage.removeItem('mse2_user');
  };

  const syncSession = (data) => {
    setToken(data.token);
    setUser(data.user);
    localStorage.setItem('mse2_token', data.token);
    localStorage.setItem('mse2_user', JSON.stringify(data.user));
  };

  const fetchProfile = async (authToken) => {
    const data = await apiRequest('/me', { authToken });
    setUser(data.user);
    localStorage.setItem('mse2_user', JSON.stringify(data.user));
  };

  const fetchExpenses = async (page = pagination.page, activeFilters = filters) => {
    if (!token) return;

    setExpenseLoading(true);
    try {
      const data = await apiRequest('/expenses', {
        authToken: token,
        query: {
          ...activeFilters,
          page,
          limit: pagination.limit
        }
      });

      setExpenses(data.expenses || []);
      setPagination((prev) => ({
        ...prev,
        ...(data.pagination || {})
      }));
    } catch (apiError) {
      setError(apiError.message);
      if (apiError.message.toLowerCase().includes('token')) {
        clearSession();
      }
    } finally {
      setExpenseLoading(false);
    }
  };

  const fetchSummary = async () => {
    if (!token) return;

    try {
      const data = await apiRequest('/expenses/summary', { authToken: token });
      setSummary(data.summary || []);
      setGrandTotal(data.grandTotal || 0);
    } catch (apiError) {
      setError(apiError.message);
    }
  };

  const refreshDashboard = async (page = pagination.page, activeFilters = filters) => {
    setDashboardLoading(true);
    setError('');
    try {
      await Promise.all([fetchExpenses(page, activeFilters), fetchSummary()]);
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;

    const boot = async () => {
      try {
        await fetchProfile(token);
        await refreshDashboard(1);
      } catch (apiError) {
        setError(apiError.message);
        clearSession();
      }
    };

    boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setAuthLoading(true);

    try {
      if (authMode === 'register') {
        await apiRequest('/register', {
          method: 'POST',
          body: {
            name: authForm.name.trim(),
            email: authForm.email.trim(),
            password: authForm.password
          }
        });

        const loginData = await apiRequest('/login', {
          method: 'POST',
          body: {
            email: authForm.email.trim(),
            password: authForm.password
          }
        });

        syncSession(loginData);
        setMessage('Registration successful. You are now logged in.');
      } else {
        const loginData = await apiRequest('/login', {
          method: 'POST',
          body: {
            email: authForm.email.trim(),
            password: authForm.password
          }
        });
        syncSession(loginData);
        setMessage('Login successful.');
      }

      setAuthForm(initialAuthForm);
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAddExpense = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await apiRequest('/expense', {
        method: 'POST',
        authToken: token,
        body: {
          title: expenseForm.title.trim(),
          amount: Number(expenseForm.amount),
          category: expenseForm.category,
          date: expenseForm.date || undefined,
          note: expenseForm.note.trim()
        }
      });

      setExpenseForm(defaultExpenseForm);
      setMessage('Expense added successfully.');
      await refreshDashboard(1);
    } catch (apiError) {
      setError(apiError.message);
    }
  };

  const startEditExpense = (expense) => {
    setEditingExpenseId(expense._id);
    setEditForm({
      title: expense.title,
      amount: String(expense.amount),
      category: expense.category,
      date: formatDateForInput(expense.date),
      note: expense.note || ''
    });
  };

  const cancelEdit = () => {
    setEditingExpenseId('');
    setEditForm(defaultExpenseForm);
  };

  const handleUpdateExpense = async (event) => {
    event.preventDefault();
    if (!editingExpenseId) return;

    setError('');
    setMessage('');
    try {
      await apiRequest(`/expense/${editingExpenseId}`, {
        method: 'PUT',
        authToken: token,
        body: {
          title: editForm.title.trim(),
          amount: Number(editForm.amount),
          category: editForm.category,
          date: editForm.date || undefined,
          note: editForm.note.trim()
        }
      });

      cancelEdit();
      setMessage('Expense updated successfully.');
      await refreshDashboard();
    } catch (apiError) {
      setError(apiError.message);
    }
  };

  const handleDeleteExpense = async (id) => {
    const confirmed = window.confirm('Delete this expense permanently?');
    if (!confirmed) return;

    setError('');
    setMessage('');
    try {
      await apiRequest(`/expense/${id}`, {
        method: 'DELETE',
        authToken: token
      });

      setMessage('Expense deleted successfully.');
      const nextPage = expenses.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page;
      await refreshDashboard(nextPage);
    } catch (apiError) {
      setError(apiError.message);
    }
  };

  const totalFromCurrentPage = useMemo(
    () => expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0),
    [expenses]
  );

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const applyFilters = async (event) => {
    event.preventDefault();
    await refreshDashboard(1, filters);
  };

  const resetFilters = async () => {
    const clearedFilters = {
      category: '',
      startDate: '',
      endDate: ''
    };
    setFilters(clearedFilters);
    setPagination((prev) => ({ ...prev, page: 1 }));
    await refreshDashboard(1, clearedFilters);
  };

  const handleLogout = () => {
    clearSession();
    setMessage('You have been logged out.');
    setError('');
  };

  return (
    <div className="app-shell">
      <div className="ambient-layer" />
      <main className="app-container">
        <header className="topbar">
          <div>
            <p className="eyebrow">MSE2</p>
            <h1>Expense Tracker Dashboard</h1>
          </div>
          {isLoggedIn && (
            <div className="user-controls">
              <span>
                Signed in as <strong>{user?.name || user?.email}</strong>
              </span>
              <button className="button secondary" onClick={handleLogout} type="button">
                Logout
              </button>
            </div>
          )}
        </header>

        {message && <p className="notice success">{message}</p>}
        {error && <p className="notice error">{error}</p>}

        {!isLoggedIn ? (
          <section className="card auth-card">
            <h2>{authMode === 'login' ? 'Login' : 'Create account'}</h2>
            <p>Connect to your deployed backend on Render and manage your expenses.</p>
            <form className="form-grid" onSubmit={handleAuthSubmit}>
              {authMode === 'register' && (
                <label>
                  Name
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={authForm.name}
                    onChange={(event) =>
                      setAuthForm((prev) => ({ ...prev, name: event.target.value }))
                    }
                  />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(event) =>
                    setAuthForm((prev) => ({ ...prev, email: event.target.value }))
                  }
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authForm.password}
                  onChange={(event) =>
                    setAuthForm((prev) => ({ ...prev, password: event.target.value }))
                  }
                />
              </label>
              <button className="button primary" disabled={authLoading} type="submit">
                {authLoading ? 'Please wait...' : authMode === 'login' ? 'Login' : 'Register'}
              </button>
            </form>
            <button
              className="text-button"
              type="button"
              onClick={() => setAuthMode((prev) => (prev === 'login' ? 'register' : 'login'))}
            >
              {authMode === 'login'
                ? 'Need an account? Register'
                : 'Already registered? Go to login'}
            </button>
          </section>
        ) : (
          <section className="dashboard">
            <div className="stats-grid">
              <article className="card stat-card">
                <h3>Total Spend</h3>
                <p>{formatCurrency(grandTotal)}</p>
              </article>
              <article className="card stat-card">
                <h3>Records</h3>
                <p>{pagination.total}</p>
              </article>
              <article className="card stat-card">
                <h3>This Page</h3>
                <p>{formatCurrency(totalFromCurrentPage)}</p>
              </article>
            </div>

            <div className="content-grid">
              <article className="card">
                <h2>Add Expense</h2>
                <form className="form-grid" onSubmit={handleAddExpense}>
                  <label>
                    Title
                    <input
                      type="text"
                      required
                      value={expenseForm.title}
                      onChange={(event) =>
                        setExpenseForm((prev) => ({ ...prev, title: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Amount
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={expenseForm.amount}
                      onChange={(event) =>
                        setExpenseForm((prev) => ({ ...prev, amount: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Category
                    <select
                      value={expenseForm.category}
                      onChange={(event) =>
                        setExpenseForm((prev) => ({ ...prev, category: event.target.value }))
                      }
                    >
                      {CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <input
                      type="date"
                      value={expenseForm.date}
                      onChange={(event) =>
                        setExpenseForm((prev) => ({ ...prev, date: event.target.value }))
                      }
                    />
                  </label>
                  <label className="full-width">
                    Note
                    <textarea
                      rows={3}
                      value={expenseForm.note}
                      onChange={(event) =>
                        setExpenseForm((prev) => ({ ...prev, note: event.target.value }))
                      }
                    />
                  </label>
                  <button className="button primary full-width" type="submit">
                    Add Expense
                  </button>
                </form>
              </article>

              <article className="card">
                <h2>Category Summary</h2>
                <ul className="summary-list">
                  {summary.length === 0 && <li>No expenses yet.</li>}
                  {summary.map((item) => (
                    <li key={item._id}>
                      <span>{item._id}</span>
                      <strong>{formatCurrency(item.total)}</strong>
                    </li>
                  ))}
                </ul>
              </article>
            </div>

            <article className="card">
              <div className="list-header">
                <h2>Expense History</h2>
                {dashboardLoading || expenseLoading ? <span className="loading">Loading...</span> : null}
              </div>

              <form className="filter-grid" onSubmit={applyFilters}>
                <label>
                  Category
                  <select
                    value={filters.category}
                    onChange={(event) => handleFilterChange('category', event.target.value)}
                  >
                    <option value="">All</option>
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Start
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(event) => handleFilterChange('startDate', event.target.value)}
                  />
                </label>
                <label>
                  End
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(event) => handleFilterChange('endDate', event.target.value)}
                  />
                </label>
                <button className="button secondary" type="submit">
                  Apply
                </button>
                <button className="button ghost" type="button" onClick={resetFilters}>
                  Reset
                </button>
              </form>

              {editingExpenseId && (
                <form className="edit-panel" onSubmit={handleUpdateExpense}>
                  <h3>Edit Expense</h3>
                  <div className="edit-grid">
                    <input
                      type="text"
                      required
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm((prev) => ({ ...prev, title: event.target.value }))
                      }
                    />
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={editForm.amount}
                      onChange={(event) =>
                        setEditForm((prev) => ({ ...prev, amount: event.target.value }))
                      }
                    />
                    <select
                      value={editForm.category}
                      onChange={(event) =>
                        setEditForm((prev) => ({ ...prev, category: event.target.value }))
                      }
                    >
                      {CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={editForm.date}
                      onChange={(event) =>
                        setEditForm((prev) => ({ ...prev, date: event.target.value }))
                      }
                    />
                    <input
                      type="text"
                      placeholder="Note"
                      value={editForm.note}
                      onChange={(event) =>
                        setEditForm((prev) => ({ ...prev, note: event.target.value }))
                      }
                    />
                  </div>
                  <div className="edit-actions">
                    <button className="button primary" type="submit">
                      Save
                    </button>
                    <button className="button ghost" type="button" onClick={cancelEdit}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Amount</th>
                      <th>Date</th>
                      <th>Note</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.length === 0 && (
                      <tr>
                        <td colSpan={6}>No expenses found for this filter.</td>
                      </tr>
                    )}
                    {expenses.map((expense) => (
                      <tr key={expense._id}>
                        <td>{expense.title}</td>
                        <td>{expense.category}</td>
                        <td>{formatCurrency(expense.amount)}</td>
                        <td>{new Date(expense.date).toLocaleDateString()}</td>
                        <td>{expense.note || '-'}</td>
                        <td>
                          <div className="action-buttons">
                            <button
                              className="button slim secondary"
                              onClick={() => startEditExpense(expense)}
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              className="button slim danger"
                              onClick={() => handleDeleteExpense(expense._id)}
                              type="button"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination">
                <button
                  className="button ghost"
                  disabled={pagination.page <= 1}
                  onClick={() => refreshDashboard(pagination.page - 1)}
                  type="button"
                >
                  Previous
                </button>
                <span>
                  Page {pagination.page} of {pagination.totalPages || 1}
                </span>
                <button
                  className="button ghost"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => refreshDashboard(pagination.page + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </article>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;

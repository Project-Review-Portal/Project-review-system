import React, { useEffect, useState } from 'react';
import axios from 'axios';
const SERVER_API_KEY= process.env.REACT_APP_SERVER_API_KEY ||"http://localhost:3626"; 
const ResetPassword = () => {
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [status, setStatus] = useState({ type: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem('token');
    if (!t) {
      setStatus({ type: 'error', message: 'You must login first to reset your password.' });
      setTimeout(() => { window.location.href = '/'; }, 1200);
    } else {
      setHasToken(true);
    }
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setStatus({ type: '', message: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setStatus({ type: 'error', message: 'Missing login session. Please sign in again.' });
        setTimeout(() => { window.location.href = '/'; }, 1000);
        return;
      }
      const res = await axios.post(`${SERVER_API_KEY}/api/auth/reset-password`, form, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStatus({ type: 'success', message: res.data.message || 'Password updated successfully. Please sign in again.' });
      // Clear session and force re-login
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setTimeout(() => { window.location.href = '/'; }, 1200);
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to reset password' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-mesh-pattern px-4">
      <div className="au-card-accent max-w-md w-full space-y-6 p-8 rounded-2xl">
        <div className="text-center">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9e7622] block mb-1">Anna University Portal</span>
          <h2 className="font-institutional text-2xl font-bold text-[#0f2336]">Reset Password</h2>
        </div>
        {status.message && (
          <div className={`${status.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'} border px-4 py-3 rounded-xl text-xs font-semibold`}>
            {status.message}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5b6878] mb-1">Current (default) password</label>
            <input type="password" name="oldPassword" value={form.oldPassword} onChange={handleChange}
              required className="neo-input block w-full rounded-xl px-3.5 py-2.5 text-sm text-[#0f2336]" />
           
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5b6878] mb-1">New password</label>
            <input type="password" name="newPassword" value={form.newPassword} onChange={handleChange}
              required className="neo-input block w-full rounded-xl px-3.5 py-2.5 text-sm text-[#0f2336]" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5b6878] mb-1">Confirm new password</label>
            <input type="password" name="confirmPassword" value={form.confirmPassword} onChange={handleChange}
              required className="neo-input block w-full rounded-xl px-3.5 py-2.5 text-sm text-[#0f2336]" />
          </div>
          <button type="submit" disabled={loading || !hasToken}
            className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#0f2336] hover:bg-[#18334d] rounded-xl transition disabled:opacity-50">
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ResetPassword;

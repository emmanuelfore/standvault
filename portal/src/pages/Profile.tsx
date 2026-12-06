import { useEffect, useState } from 'react';
import { Lock, Mail, Phone, Save, ShieldCheck, User } from 'lucide-react';
import api from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, Field, inputClass, Label, ScreenHeader, Spinner } from '../components/MobileUI';

const Profile = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        const response = await api.get(`/buyers/${buyerId}`, { params: { includeSchedule: false } });
        const buyer = response.data;
        setFirstName(buyer?.first_name || '');
        setLastName(buyer?.last_name || '');
        setPhone(buyer?.phone_number || '');
      } catch (err: any) {
        setError(err.response?.data?.error || 'Unable to load your profile.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [buyerId]);

  const saveProfile = async () => {
    if (!buyerId) return;
    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/buyers/${buyerId}/details`, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone_number: phone,
      });
      setNotice('Profile updated successfully');
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    if (!newPassword) {
      setError('Please enter a new password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError('Use a password that fits within 72 UTF-8 bytes.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setPasswordSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setNotice('Password updated successfully');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Failed to update password');
    } finally {
      setPasswordSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="min-h-screen bg-[#020617] pb-8">
      <ScreenHeader title="My Profile" back />

      <div className="p-5">
        {error && <p className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="mb-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-300">{notice}</p>}

        <Card className="mb-5 rounded-3xl bg-white/[0.03] p-6">
          <div className="mb-5 flex items-center gap-3">
            <User size={20} className="text-indigo-400" />
            <h2 className="text-lg font-black text-white">Personal Information</h2>
          </div>

          <Field>
            <Label>First Name</Label>
            <input className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="First Name" />
          </Field>
          <Field>
            <Label>Last Name</Label>
            <input className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Last Name" />
          </Field>
          <Field>
            <Label>Phone Number</Label>
            <div className="relative">
              <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${inputClass} pl-11`} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone Number" />
            </div>
          </Field>
          <Field>
            <Label>Email Address (Read-only)</Label>
            <div className="relative">
              <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" />
              <input className={`${inputClass} border-transparent bg-white/[0.02] pl-11 text-slate-600`} value={user?.email || ''} readOnly />
            </div>
          </Field>

          <button
            type="button"
            onClick={saveProfile}
            disabled={saving}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-500 py-3.5 text-[15px] font-black text-white disabled:opacity-60"
          >
            <Save size={19} /> {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </Card>

        <Card className="mb-5 rounded-3xl bg-white/[0.03] p-6">
          <div className="mb-3 flex items-center gap-3">
            <ShieldCheck size={20} className="text-red-400" />
            <h2 className="text-lg font-black text-white">Security & Password</h2>
          </div>
          <p className="mb-5 text-[13px] text-slate-500">Update your account password below.</p>

          <Field>
            <Label>New Password</Label>
            <div className="relative">
              <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="password" className={`${inputClass} pl-11`} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" />
            </div>
          </Field>
          <Field>
            <Label>Confirm New Password</Label>
            <div className="relative">
              <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="password" className={`${inputClass} pl-11`} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" />
            </div>
          </Field>

          <button
            type="button"
            onClick={changePassword}
            disabled={passwordSaving}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-700 py-3.5 text-[15px] font-black text-white disabled:opacity-60"
          >
            <Lock size={19} /> {passwordSaving ? 'Updating...' : 'Update Password'}
          </button>
        </Card>

        <p className="text-center text-[11px] font-semibold text-slate-600">Logged in as {user?.email}</p>
      </div>
    </div>
  );
};

export default Profile;

import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { createScorerAccount, fetchScorers, updateScorerAccount } from '../lib/authApi.js';
import { Button } from '../components/ui/Button.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';
import { Modal } from '../components/ui/Modal.jsx';

export function ScorersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('scorer');
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setUsers(await fetchScorers());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      await createScorerAccount({ name: name.trim(), email: email.trim(), password, role });
      setName('');
      setEmail('');
      setPassword('');
      setRole('scorer');
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(u) {
    setError('');
    try {
      await updateScorerAccount(u.id, { isActive: !u.isActive });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Administration
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-[-0.02em]">Scorer Accounts</h1>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <UserPlus className="h-3.5 w-3.5" />
          Add Account
        </Button>
      </div>

      <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

      <div className="overflow-x-auto rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-default)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-default)]">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                  Loading accounts...
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold">{u.name}</td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">{u.email}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      variant={u.isActive ? 'success' : 'danger'}
                      label={u.isActive ? 'Active' : 'Disabled'}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="secondary" size="sm" onClick={() => toggleActive(u)}>
                      {u.isActive ? 'Disable' : 'Enable'}
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Scorer Account"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="text-xs font-semibold">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            >
              <option value="scorer">Scorer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={creating}>
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

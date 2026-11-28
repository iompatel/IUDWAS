import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Settings, Shield, Sparkles, Database, Save, Archive } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';

export const AdminSettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<any>({
    max_file_size_mb: '50',
    default_sla_days: '5',
    ocr_auto_scan_enabled: 'true',
    ocr_engine_enabled: 'true',
    maintenance_banner: '',
    rate_auth_ip_max: '20',
    rate_auth_free_attempts: '5',
    rate_auth_backoff_base_sec: '2',
    rate_public_max: '120',
    rate_auth_user_max: '500',
    rate_upload_max: '30',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const loadSettings = async () => {
    setLoading(true);
    try {
      const [res, backupsRes] = await Promise.all([api.system.getSettings(), api.system.backups()]);
      const data = res.data?.settings || (res.data as any) || {};
      setSettings({
        max_file_size_mb: String(data?.max_file_size_mb ?? 50),
        default_sla_days: String(data?.default_sla_days ?? 5),
        ocr_auto_scan_enabled: String(data?.ocr_auto_scan_enabled ?? true),
        ocr_engine_enabled: String(data?.ocr_engine_enabled ?? true),
        maintenance_banner: String(data?.maintenance_banner ?? ''),
        rate_auth_ip_max: String(data?.rate_auth_ip_max ?? 20),
        rate_auth_free_attempts: String(data?.rate_auth_free_attempts ?? 5),
        rate_auth_backoff_base_sec: String(data?.rate_auth_backoff_base_sec ?? 2),
        rate_public_max: String(data?.rate_public_max ?? 120),
        rate_auth_user_max: String(data?.rate_auth_user_max ?? 500),
        rate_upload_max: String(data?.rate_upload_max ?? 30),
      });
      setBackups(backupsRes.data);
    } catch (err: any) {
      showToast('error', 'Failed to load settings', err.message);
    } finally {
      setLoading(false);
    }
  };

  const [backups, setBackups] = useState<Array<{ filename: string; size: number; created_at: string }>>([]);

  const createBackup = async () => {
    setSaving(true);
    try {
      const response = await api.system.createBackup();
      setBackups((items) => [response.data, ...items]);
      showToast('success', 'Database backup created', response.data.filename);
    } catch (err: any) {
      showToast('error', 'Backup failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.system.updateSettings(settings);
      showToast('success', 'Settings saved', 'System configurations updated immediately.');
    } catch (err: any) {
      showToast('error', 'Save failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading system settings..." />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="University policies"
        title="System settings & policies"
        description="Configure university-wide SLA thresholds, document quotas, and AI OCR processing rules."
      />

      <form onSubmit={handleSave} className="space-y-6 p-6 sm:p-8">
        {/* Document Vault & Quota Policy */}
        <AppleCard className="p-5 sm:p-6">
          <h3 className="text-base font-bold text-[color:var(--label-primary)] flex items-center gap-2">
            <Database className="h-4.5 w-4.5" /> Document vault policies
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AppleInput
              label="Maximum file upload limit (MB)"
              type="number"
              min="5"
              max="200"
              value={settings.max_file_size_mb}
              onChange={(e) => setSettings({ ...settings, max_file_size_mb: e.target.value })}
            />

            <AppleInput
              label="Default SLA review turnaround (days)"
              type="number"
              min="1"
              max="30"
              value={settings.default_sla_days}
              onChange={(e) => setSettings({ ...settings, default_sla_days: e.target.value })}
            />
          </div>
        </AppleCard>

        {/* AI & Automation Policies */}
        <AppleCard className="p-5 sm:p-6">
          <h3 className="text-base font-bold text-[color:var(--label-primary)] flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5" /> AI & OCR automation
          </h3>

          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
              <div>
                <h4 className="text-[12px] font-semibold text-[color:var(--label-primary)]">
                  Automatic OCR text extraction
                </h4>
                <p className="text-[11px] text-[color:var(--label-secondary)]">
                  Automatically parse and index text on all uploaded PDFs and images.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.ocr_auto_scan_enabled !== 'false'}
                onChange={(e) => setSettings({ ...settings, ocr_auto_scan_enabled: String(e.target.checked) })}
                className="w-4 h-4 rounded border-apple-blue cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
              <div>
                <h4 className="text-[12px] font-semibold text-[color:var(--label-primary)]">
                  OCR engine
                </h4>
                <p className="text-[11px] text-[color:var(--label-secondary)]">
                  Enable automatic optical character recognition on document upload.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.ocr_engine_enabled !== 'false'}
                onChange={(e) => setSettings({ ...settings, ocr_engine_enabled: String(e.target.checked) })}
                className="w-4 h-4 rounded border-apple-blue cursor-pointer"
              />
            </div>
          </div>
        </AppleCard>

        {/* Security & Maintenance */}
        <AppleCard className="p-5 sm:p-6">
          <h3 className="text-base font-bold text-[color:var(--label-primary)] flex items-center gap-2">
            <Shield className="h-4.5 w-4.5" /> Maintenance banner
          </h3>

          <AppleInput
            label="System maintenance banner (Leave empty for normal operation)"
            placeholder="e.g. Scheduled maintenance this Sunday at 02:00 UTC."
            value={settings.maintenance_banner || ''}
            onChange={(e) => setSettings({ ...settings, maintenance_banner: e.target.value })}
          />
        </AppleCard>

        {/* Rate Limiting Policies */}
        <AppleCard className="p-5 sm:p-6">
          <h3 className="text-base font-bold text-[color:var(--label-primary)] flex items-center gap-2">
            <Shield className="h-4.5 w-4.5" /> Rate limiting thresholds
          </h3>

          <p className="text-[12px] text-[color:var(--label-secondary)]">
            Configure threshold limits across endpoint tiers. Authentication routes enforce strict sliding-window IP limits combined with per-account exponential backoff to prevent brute-force attacks.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-3">
            <AppleInput
              label="Auth IP limit (Req / 15m)"
              type="number"
              min="5"
              max="200"
              value={settings.rate_auth_ip_max}
              onChange={(e) => setSettings({ ...settings, rate_auth_ip_max: e.target.value })}
            />

            <AppleInput
              label="Auth free attempts before backoff"
              type="number"
              min="1"
              max="20"
              value={settings.rate_auth_free_attempts}
              onChange={(e) => setSettings({ ...settings, rate_auth_free_attempts: e.target.value })}
            />

            <AppleInput
              label="Auth base backoff (seconds)"
              type="number"
              min="1"
              max="60"
              value={settings.rate_auth_backoff_base_sec}
              onChange={(e) => setSettings({ ...settings, rate_auth_backoff_base_sec: e.target.value })}
            />

            <AppleInput
              label="Public endpoints limit (Req / 15m)"
              type="number"
              min="20"
              max="1000"
              value={settings.rate_public_max}
              onChange={(e) => setSettings({ ...settings, rate_public_max: e.target.value })}
            />

            <AppleInput
              label="Auth user actions (Req / 15m)"
              type="number"
              min="50"
              max="5000"
              value={settings.rate_auth_user_max}
              onChange={(e) => setSettings({ ...settings, rate_auth_user_max: e.target.value })}
            />

            <AppleInput
              label="Upload cap (Files / hour)"
              type="number"
              min="5"
              max="300"
              value={settings.rate_upload_max}
              onChange={(e) => setSettings({ ...settings, rate_upload_max: e.target.value })}
            />
          </div>
        </AppleCard>

        <div className="flex justify-end">
          <AppleButton
            type="submit"
            variant="primary"
            size="lg"
            loading={saving}
            icon={<Save className="h-4 w-4" />}
          >
            Save all settings
          </AppleButton>
        </div>
      </form>

      <AppleCard className="p-5 sm:p-6 mt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[color:var(--label-primary)] flex items-center gap-2">
              <Archive className="h-4.5 w-4.5" /> Database backups
            </h3>
            <p className="text-[12px] text-[color:var(--label-secondary)]">
              Creates a transactionally consistent SQLite backup in protected server storage.
            </p>
          </div>
          <AppleButton variant="tinted" loading={saving} onClick={createBackup}>
            Create backup
          </AppleButton>
        </div>

        <div className="mt-4 divide-y divide-[color:var(--separator)]">
          {backups.slice(0, 5).map((backup) => (
            <div key={backup.filename} className="py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-mono font-semibold text-[color:var(--label-primary)] truncate">{backup.filename}</p>
                <p className="text-[10px] text-[color:var(--label-tertiary)] mt-0.5">
                  {new Date(backup.created_at).toLocaleString()}
                </p>
              </div>
              <span className="text-[10px] text-[color:var(--label-tertiary)] whitespace-nowrap">
                {(backup.size / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
          ))}

          {!backups.length && (
            <p className="py-4 text-[12px] text-[color:var(--label-tertiary)] text-center">
              No backups have been created yet.
            </p>
          )}
        </div>
      </AppleCard>
    </div>
  );
};
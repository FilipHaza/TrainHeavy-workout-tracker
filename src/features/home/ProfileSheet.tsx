import { useId, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { NumericInput } from '../../components/ui/NumericInput';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import type { Settings } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface ProfileSheetProps {
  open: boolean;
  onClose: () => void;
  settings: Settings;
}

export function ProfileSheet({ open, onClose, settings }: ProfileSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [profileName, setProfileName] = useState(settings.profileName ?? '');
  const [heightCm, setHeightCm] = useState<number | null>(settings.heightCm ?? null);
  const [targetWeightKg, setTargetWeightKg] = useState<number | null>(settings.targetWeightKg ?? null);
  const [saving, setSaving] = useState(false);
  const nameInputId = useId();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await settingsRepo.update({
        profileName: profileName.trim(),
        heightCm,
        targetWeightKg,
      });
      pushToast('Profile updated', 'success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="My Profile"
      subtitle="Personal stats & bodyweight target"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label
            htmlFor={nameInputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Display Name
          </label>
          <input
            id={nameInputId}
            name="profileName"
            autoComplete="name"
            type="text"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            placeholder="e.g. Filip…"
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3.5 text-sm font-semibold text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Height (cm)
            </label>
            <NumericInput
              mode="integer"
              value={heightCm}
              onCommit={setHeightCm}
              placeholder="180"
              min={100}
              max={250}
              ariaLabel="Height in centimeters"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
              Goal Weight (kg)
            </label>
            <NumericInput
              mode="decimal"
              value={targetWeightKg}
              onCommit={setTargetWeightKg}
              placeholder="82,5"
              min={20}
              max={300}
              ariaLabel="Goal weight in kg"
            />
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? 'Saving…' : 'Save Profile'}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}

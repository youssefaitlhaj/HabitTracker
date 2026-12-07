import { useEffect } from 'react';
import { useProfileUpdate } from '@/state/actions';
import { useProfile } from '@/state/ledger';
import { useTheme } from '@/ui/theme';

/**
 * Keeps this device's colour palette in step with the account, so every device matches.
 * The account wins once it has a palette; until then, a choice made on this device before
 * palettes synced is copied into the account instead of being reset to Oat.
 */
export function usePaletteSync(): void {
  const saved = useProfile().data?.palette;
  const { palette, setPalette } = useTheme();
  const update = useProfileUpdate();

  // Runs only when the account's value arrives or changes (here or on another device), not on local picks:
  // the picker sets both at once, so they never disagree for long.
  useEffect(() => {
    if (saved === undefined) return; // profile not loaded yet
    if (saved) setPalette(saved);
    else if (palette !== 'oat') update.mutate({ palette });
  }, [saved]);
}

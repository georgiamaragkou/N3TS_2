import { useCallback, useEffect, useState } from 'react';
import { MainMenu } from './components/MainMenu';
import { SolidWorkspace } from './components/SolidWorkspace';
import type { NetAttempt, SolidId } from './types/solids';

const STORAGE_KEY = 'anaptygmata-stereon-progress-v1';

function loadSavedAttempts(): Record<string, NetAttempt> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, NetAttempt>;
    }
  } catch {
    // Ignore storage errors
  }
  return {};
}

function getInitialSolidFromUrl(): SolidId | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const solidParam = params.get('solid') as SolidId | null;
  const validSolids: SolidId[] = [
    'cube',
    'rectangular_prism',
    'square_pyramid',
    'triangular_pyramid',
    'cylinder',
    'cone',
  ];
  if (solidParam && validSolids.includes(solidParam)) {
    return solidParam;
  }
  if (params.get('autostart') === '1') {
    return 'cube';
  }
  return null;
}

export default function App() {
  const [selectedSolidId, setSelectedSolidId] = useState<SolidId | null>(getInitialSolidFromUrl);
  const [attempts, setAttempts] = useState<Record<string, NetAttempt>>(loadSavedAttempts);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(attempts));
    } catch {
      // Ignore storage quota errors
    }
  }, [attempts]);

  const handleRecordAttempt = useCallback((netId: string, attempt: NetAttempt) => {
    setAttempts((prev) => ({
      ...prev,
      [netId]: attempt,
    }));
  }, []);

  if (selectedSolidId === null) {
    return (
      <MainMenu
        attempts={attempts}
        onSelectSolid={(id) => setSelectedSolidId(id)}
      />
    );
  }

  return (
    <SolidWorkspace
      solidId={selectedSolidId}
      attempts={attempts}
      onRecordAttempt={handleRecordAttempt}
      onReturnToMenu={() => setSelectedSolidId(null)}
    />
  );
}

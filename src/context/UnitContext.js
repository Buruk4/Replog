import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getWeightUnitPreference, setWeightUnitPreference } from '../db/database';

const UnitContext = createContext({
  unit: 'kg',
  setUnit: async () => 'kg',
  refreshUnit: async () => 'kg',
});

export function UnitProvider({ children }) {
  const [unit, setUnitState] = useState('kg');

  const refreshUnit = useCallback(async () => {
    const saved = await getWeightUnitPreference().catch(() => 'kg');
    setUnitState(saved === 'lb' ? 'lb' : 'kg');
    return saved;
  }, []);

  useEffect(() => {
    refreshUnit();
  }, [refreshUnit]);

  const setUnit = useCallback(async (nextUnit) => {
    const saved = await setWeightUnitPreference(nextUnit);
    setUnitState(saved);
    return saved;
  }, []);

  const value = useMemo(
    () => ({ unit, setUnit, refreshUnit }),
    [unit, setUnit, refreshUnit],
  );

  return <UnitContext.Provider value={value}>{children}</UnitContext.Provider>;
}

export function useWeightUnit() {
  return useContext(UnitContext);
}

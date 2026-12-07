import { PlannedPage } from '@/features/Planned';

export default function UtilitiesPage() {
  return (
    <PlannedPage
      title="Industrial Utilities"
      phase="Phase 5"
      items={[
        'Air compressor C-301 (motor M-301, soft starter) and receiver tank pressure model',
        'Compressed-air header with leakage',
        'Backup generator with automatic transfer to the main bus',
        'Utility loads and energy consumption',
        'Faults: low air pressure, compressor overload, air leak, generator unavailable',
      ]}
    />
  );
}

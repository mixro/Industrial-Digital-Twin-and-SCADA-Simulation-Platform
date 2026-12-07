import { PlannedPage } from '@/features/Planned';

export default function ThermalPage() {
  return (
    <PlannedPage
      title="Thermal & Process Control"
      phase="Phase 5"
      items={[
        'Heated vessel with cooling jacket: first-order thermal capacity and heat-loss model',
        'PID temperature loop faceplate: setpoint, process value, heater and cooling output',
        'Temperature rate of change, heat rate (kW)',
        'Faults: overtemperature, cooling failure, sensor failure, heater failure',
        'Scenario 8: cooling failure and temperature rise',
      ]}
    />
  );
}

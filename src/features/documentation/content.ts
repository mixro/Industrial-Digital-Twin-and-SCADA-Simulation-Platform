import type { DepartmentId } from '@/types/contracts';

/**
 * Hand-written documentation text for the System Documentation page.
 * Equipment lists, ratings, alarms and scenarios on that page come from the live plant
 * definition, so they stay correct when the plant changes; this file adds the explanations.
 */

export const PAGE_DOCS: Record<string, { summary: string; use: string[] }> = {
  '/': {
    summary: 'The landing page: plant-wide status at a glance.',
    use: ['Read plant demand, energy, production rate and good units at the top.', 'See which equipment is running, stopped or faulted.', 'Check each department card (Normal, Warning, Fault) and jump into it.', 'Follow recent events and active alarms without leaving the page.'],
  },
  '/twin': {
    summary: 'The full animated 2D process mimic of the plant, driven only by engine state.',
    use: ['Click or tab to any symbol to open the inspector with live values, ratings, connections and controls.', 'Filter by department, show abnormal equipment only, or hide labels.', 'Pan with drag, zoom with the wheel or the buttons, and use the simplified list view on small screens.', 'Selecting an item outlines everything upstream and downstream of it.'],
  },
  '/plant-3d': {
    summary: 'A realistic 3D model of the whole plant. Everything that moves follows the live simulation.',
    use: ['Drag to orbit, scroll or pinch to zoom and right-drag to move, or use the camera views and the guided tour.', 'Select equipment in the model, by its label or from the "Go to equipment" list to open the inspector with values and controls.', 'Look into the tanks and the vessel to see the real levels, the agitator and the contents changing colour with temperature.', 'Follow the moving bands on pipes and cables to see power, water, cooling water and air, and turn them, the labels or the roof on and off.', 'Switch to night: the lamps are fed from AUX-01, so a power cut darkens the plant until G-01 takes over.'],
  },
  '/electrical': {
    summary: 'Supply, transformer, main breaker and bus: voltages, currents, power, power factor and energy.',
    use: ['Open, close and reset CB-01 (with confirmation).', 'Watch transformer loading and its thermal state.', 'Follow bus voltage and power trends during faults.'],
  },
  '/motors': {
    summary: 'The conveyor drive (VFD-101 + M-101) and the pump motor M-201.',
    use: ['Start, stop and reset motors; set the VFD frequency reference.', 'Read speed, slip, torque, current, power factor, thermal state and vibration.', 'See the motor state machine and the overload pre-alarm and trip.'],
  },
  '/fluid': {
    summary: 'Water transfer from T-201 to T-202 with pump P-201 and level control LIC-202.',
    use: ['Start and stop P-201 and see its start permissives.', 'Switch LIC-202 between AUTO and MANUAL, change the level setpoint or move XV-201 by hand.', 'Compare the LT-202 transmitter with the true model level when a sensor fails.'],
  },
  '/production': {
    summary: 'Line 1: conveyor CV-101, inspection, reject diverter and outfeed counter.',
    use: ['Start, stop and E-stop the line; reset counters.', 'Enable or disable reject sorting at DV-101.', 'Read production rate, utilisation, downtime, good and rejected units.'],
  },
  '/thermal': {
    summary: 'Jacketed vessel TK-301 held at its setpoint by the split-range controller TIC-301.',
    use: ['Change the temperature setpoint or drive the controller output by hand in MANUAL.', 'Start and stop the agitator AG-301 and see its permissives.', 'Read the live heat balance: heater, process heat, jacket cooling and losses.'],
  },
  '/utilities': {
    summary: 'Standby power (G-01 and ATS-01), compressed air (C-401, R-401) and cooling water (P-401, CT-401).',
    use: ['Cut and restore the utility supply to watch the generator take over.', 'Test-run, stop, reset and refuel G-01; set ATS-01 to AUTO or MANUAL.', 'Start, stop and reset the compressor, cooling water pump and tower fan.'],
  },
  '/instrumentation': {
    summary: 'Tags, signal quality, the virtual PLC and control loops.',
    use: ['Browse every tag with its unit, range, I/O type and whether it is measured, calculated or estimated.', 'See BAD and stale quality during sensor failures and communication loss.', 'Check PLC-01 status.'],
  },
  '/alarms': {
    summary: 'Active alarms, alarm history and the event log.',
    use: ['Filter by priority, department and state.', 'Acknowledge one alarm or all of them.', 'Read who did what and when in the event log (commands, interlocks, protections, faults).'],
  },
  '/learn': {
    summary: 'A step-by-step course: how to use the platform, how each part of the plant works, and how to handle faults.',
    use: ['Start with lesson 1, or open any lesson directly.', 'Do the task in each step on the live plant: it is ticked off when the simulation shows it happened.', 'Follow a lesson onto other pages: the guide stays at the bottom of the screen until you end it.', 'Answer the question at the end to finish a lesson. Progress is kept in this browser.'],
  },
  '/lab': {
    summary: 'Simulation control for engineers: scenarios, fault injection, speed and reset.',
    use: ['Run any of the ten predefined scenarios and watch its key measurements live.', 'Inject or clear individual faults on any equipment.', 'Compare stored scenario runs and export a report.', 'Reset the plant to the baseline "Normal production".'],
  },
  '/trends': {
    summary: 'Time-series charts for any measurements on one time axis.',
    use: ['Use presets or pick up to six measurements.', 'Choose the last 5 min, 15 min or 1 h (live memory), or 24 h, 7 days and a custom range (historian).', 'Look at earlier simulation runs and export CSV (min, average and max for historian ranges).'],
  },
  '/equipment': {
    summary: 'The equipment registry: every item with type, location, dependencies, model source and live status.',
    use: ['Search, filter and group by department.', 'As Administrator: edit ratings, connections and notes; change alarm limits on the running plant; add registry-only equipment; import or export the registry as JSON.'],
  },
  '/settings': {
    summary: 'Local settings for this browser.',
    use: ['Change user name and role.', 'Turn on reduced motion.', 'See simulation and service status, set how many historian runs to keep, and clear stored history.'],
  },
  '/docs': {
    summary: 'This page.',
    use: ['Read how the plant works and jump from any description to the page or equipment it describes.'],
  },
};

export const DEPT_DOCS: Record<DepartmentId, { purpose: string; flows: string; depends: string }> = {
  electrical: {
    purpose: 'Brings 11 kV utility power through TX-01 and CB-01 onto the 400 V bus BUS-01, which feeds the MCC and auxiliary loads.',
    flows: 'Every electrical load in the plant adds to the bus demand: motors, the heater, the compressor, pumps and fans. Transformer loading and thermal state follow that demand.',
    depends: 'When the utility fails, the Utilities department supplies the bus from G-01 through ATS-01. Every other department depends on this one.',
  },
  motors: {
    purpose: 'Converts electrical power into motion: M-101 drives the conveyor through VFD-101, and M-201 drives the transfer pump direct-on-line.',
    flows: 'Motor speed, torque and current follow the load the driven machine presents. Overloads heat the thermal model until the relay trips.',
    depends: 'Needs an energized MCC-01. Feeds Manufacturing (belt speed) and Water & Fluid (pump speed).',
  },
  fluid: {
    purpose: 'Moves water from source tank T-201 to process tank T-202 and holds T-202 at its level setpoint.',
    flows: 'XV-200 tops up T-201. P-201 pumps through XV-201, which LIC-202 positions. The process draws 15 m³/h from T-202.',
    depends: 'Needs M-201 running. Dry-run protection and LSHH-202 protect the pump and tank.',
  },
  production: {
    purpose: 'Line 1 carries products past an inspection photo-eye, removes rejects and counts good units.',
    flows: 'Products are spaced 0.8 m apart. PE-101 inspects at 2.5 m, DV-101 diverts rejects at 4.0 m, PE-102 counts at 5.4 m.',
    depends: 'Needs M-101 for belt speed and instrument air from R-401 for the diverter (below 4 bar rejects are no longer removed).',
  },
  thermal: {
    purpose: 'Keeps the jacketed, agitated vessel TK-301 at its temperature setpoint.',
    flows: 'The running process releases heat, so the controller normally cools through TCV-301. When the process stops it heats with H-301.',
    depends: 'Needs cooling water from P-401 and power for the heater and agitator. TSHH-301 stops the agitator if cooling is lost.',
  },
  utilities: {
    purpose: 'Standby power, compressed air and cooling water for the rest of the plant.',
    flows: 'G-01 starts when the utility fails and ATS-01 moves the bus onto it. C-401 keeps R-401 between 6.5 and 7.5 bar. P-401 and CT-401 circulate and cool the water for the vessel jacket and the compressor aftercooler.',
    depends: 'Everything here needs the bus. The compressor also needs cooling water.',
  },
  instrumentation: {
    purpose: 'The control system: the virtual PLC, control loops, transmitters and the SCADA link.',
    flows: 'PLC-01 runs the interlocks and the LIC-202 and TIC-301 loops every 100 ms. Tags carry a quality flag: GOOD, BAD or UNCERTAIN.',
    depends: 'If SCADA loses communication with PLC-01, values freeze with BAD quality and commands are rejected, but the PLC keeps controlling the plant.',
  },
};

/** Extra explanation per equipment item, shown with its registry description. */
export const COMPONENT_NOTES: Record<string, string> = {
  'GRID-01': 'Ideal 11 kV, 50 Hz source. Faults: grid failure, undervoltage, overvoltage and frequency deviation.',
  'TX-01': '250 kVA, 4 % impedance. Its thermal model trips CB-01 at 115 %. The transformer overload scenario adds a 230 kW load bank.',
  'CB-01': 'Main incomer. Red means closed (live), green means open, amber means tripped. A trip needs a reset before it can close. Opening it does not start the generator, because the utility itself is still healthy.',
  'BUS-01': '400 V three-phase busbar. Voltage, current, active, reactive and apparent power and power factor come from the sum of all loads.',
  'MCC-01': 'Motor control centre that feeds the drives, pumps, heater and utilities. It is live whenever the bus is live.',
  'AUX-01': 'Lighting, HVAC and IT: a constant 30 kW at 0.9 power factor.',
  'VFD-101': 'V/f inverter for M-101 with 5 s ramps, stall prevention above 1.5 × rated current, and an undervoltage fault below 0.8 pu.',
  'M-101': '11 kW, 4-pole conveyor motor. Speed follows Ns = 120 f / P minus slip. The overload relay pre-alarms at 85 % thermal state and trips at 100 %; reset is allowed below 60 %.',
  'M-201': '4 kW, 2-pole motor on a direct-on-line starter: 4 to 8 × rated current while starting. It coasts down when stopped.',
  'P-201': 'Centrifugal pump. Flow is where the pump curve meets the system curve, so closing XV-201 cuts flow and raises pressure.',
  'T-201': 'Source tank, 10 m³. XV-200 opens below 50 % and closes above 75 %. Below 10 % P-201 may not start.',
  'T-202': 'Process tank, 10 m³. LT-202 is the transmitter, LSHH-202 an independent switch at 95 % that stops P-201.',
  'XV-200': 'On/off make-up valve, controlled by the T-201 level switches.',
  'XV-201': 'Control valve on the pump discharge. LIC-202 positions it in AUTO; operators move it in MANUAL.',
  'LIC-202': 'PI level controller (Kp 4, Ti 40 s). If LT-202 goes BAD it holds its output instead of acting on a wrong value.',
  'CV-101': '6 m belt at 0.5 m/s. A jam is reported when the belt is below 20 % of its reference speed for 3 s.',
  'PE-101': 'Inspection photo-eye; about 4 % of products are rejects.',
  'DV-101': 'Pneumatic diverter that pushes rejects off the belt. It needs at least 4 bar of instrument air.',
  'PE-102': 'Outfeed photo-eye that counts good products. A stuck sensor raises "no detection" after 20 s.',
  'TK-301': 'Jacketed vessel with a lumped heat balance. TSHH-301 operates at 80 °C and resets below 70 °C.',
  'H-301': '18 kW thyristor-controlled heater. It is locked out while TSHH-301 is operated.',
  'TCV-301': 'Jacket cooling valve, opened by the lower half of the TIC-301 output.',
  'TIC-301': 'Split-range PI (Kp 8 %/K, Ti 200 s): 0–50 % output opens TCV-301, 50–100 % drives H-301. It holds its output on a BAD sensor.',
  'AG-301': 'Agitator; the process releases about 20 kW of heat while it runs. Start needs TK-301 below 70 °C and cooling water flow.',
  'G-01': '150 kVA diesel set: 2 s start delay, 5 s cranks (3 attempts), 4 s ramp. Fuel use rises with load; 500 L tank. Trips at 110 % load after 5 s.',
  'ATS-01': 'Transfers BUS-01 to G-01 2 s after the generator is ready and back to the utility after 10 s of healthy supply. MANUAL disables automatic starting.',
  'C-401': 'Rotary screw compressor with load/unload control (7.5 kW loaded, 2.4 kW unloaded). It trips after 60 s loaded without cooling water.',
  'R-401': '1 m³ receiver. Low pressure alarm at 5.5 bar g, low-low at 4.0 bar g.',
  'P-401': '30 m³/h cooling water pump. It restarts by itself 5 s after the supply returns.',
  'CT-401': 'Cooling tower; supply temperature rises by about 6 K when the fan is off.',
  'PLC-01': 'Virtual PLC with a 100 ms scan. It keeps running when SCADA loses communication with it.',
};

export const INTERLOCKS: { name: string; rule: string; link: string }[] = [
  { name: 'P-201 start permissives', rule: 'MCC-01 energized, T-201 ≥ 10 %, T-202 < 90 %.', link: '/fluid' },
  { name: 'Dry-run protection', rule: 'Stops P-201 after 3 s with no suction.', link: '/fluid' },
  { name: 'LSHH-202', rule: 'Stops P-201 at 95 % in T-202, independent of LT-202.', link: '/fluid' },
  { name: 'M-101 start permissives', rule: 'MCC-01 energized and the line E-stop reset.', link: '/motors' },
  { name: 'Motor overload relays', rule: 'Trip at 100 % thermal state; reset below 60 %.', link: '/motors' },
  { name: 'Transformer protection', rule: 'CB-01 trips at 115 % transformer thermal state; reset below 80 %.', link: '/electrical' },
  { name: 'TSHH-301', rule: 'At 80 °C stops AG-301 and locks out H-301 until below 70 °C.', link: '/thermal' },
  { name: 'AG-301 start permissives', rule: 'TK-301 below 70 °C and cooling water flowing.', link: '/thermal' },
  { name: 'Compressor discharge temperature', rule: 'C-401 trips after 60 s loaded without cooling water.', link: '/utilities' },
  { name: 'Generator protection', rule: 'Fail to start after 3 cranks, overload above 110 % for 5 s, bus fault, out of fuel.', link: '/utilities' },
  { name: 'Controller AUTO permissives', rule: 'LIC-202 and TIC-301 refuse AUTO while their transmitter is BAD.', link: '/instrumentation' },
  { name: 'Communication loss', rule: 'Commands are rejected and values freeze with BAD quality while PLC-01 is unreachable.', link: '/instrumentation' },
];

export const GLOSSARY: [string, string][] = [
  ['ATS', 'Automatic transfer switch: chooses between the utility and the generator.'],
  ['CB', 'Circuit breaker.'],
  ['DOL', 'Direct-on-line starter: full voltage at once, high starting current.'],
  ['E-stop', 'Emergency stop. Latches until it is reset.'],
  ['Interlock', 'Logic in the PLC that stops or blocks equipment to protect people, equipment or product.'],
  ['MCC', 'Motor control centre.'],
  ['Permissive', 'A condition that must be true before equipment may start.'],
  ['PI controller', 'Proportional-integral control loop (LIC-202, TIC-301).'],
  ['Quality', 'GOOD, UNCERTAIN, BAD or UNAVAILABLE: how far a value can be trusted.'],
  ['Slip', 'How far an induction motor runs below synchronous speed; it grows with load.'],
  ['Split range', 'One controller output drives two actuators over different parts of its range.'],
  ['Tag', 'A named signal, for example M101_CURRENT, with unit, range and quality.'],
  ['Thermal state', 'Estimated heating of a motor or transformer in %. Protection trips at 100 % (115 % for TX-01).'],
  ['VFD', 'Variable-frequency drive.'],
];

export const FAQ: [string, string][] = [
  ['Why does opening CB-01 not start the generator?', 'ATS-01 watches the utility supply ahead of CB-01. Opening or tripping CB-01 does not mean the utility failed, and starting the generator onto a bus fault would be unsafe. Use "Cut utility supply" on the Utilities page instead.'],
  ['Why is the heater off while the vessel is running?', 'The process releases heat, so TIC-301 cools with TCV-301. The heater only works when AG-301 is stopped or the setpoint is raised.'],
  ['Why do the conveyor and pump stay stopped after power returns?', 'Process motors need an operator restart after a supply loss. Utility drives (P-401, CT-401, C-401) restart by themselves.'],
  ['Why are my buttons greyed out?', 'Your role does not allow that action. The engine also rejects it with a reason, even if the button were pressed. Change role in the header.'],
  ['Where is my data stored?', 'In this browser only: alarms, events, scenario runs and historian trends in IndexedDB, the registry and settings in local storage. Nothing is sent to a server.'],
  ['How do I fill a 24 hour trend quickly?', 'Set the speed in the header to 360x: a simulated day takes about 4 minutes.'],
];

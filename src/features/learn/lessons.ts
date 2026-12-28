import type { PlantSnapshot, Role } from '@/types/contracts';

/**
 * The Learn course. Each lesson is a list of short steps followed by one question.
 * A step can carry a task, which is checked against the live plant, so numbers and
 * states quoted here must match the simulation (see __tests__/lessons.test.ts).
 */

export interface LearnContext {
  snap: PlantSnapshot;
  path: string;
  selected: string | null;
  role: Role;
}

export type StepAction =
  | { kind: 'scenario'; id: string }
  /** Stops the last scenario and clears the faults it injected. */
  | { kind: 'clear-scenario' }
  | { kind: 'reset' };

export interface LessonStep {
  title: string;
  body: string[];
  /** Page where this step is best followed. */
  page?: string;
  /** Equipment to open in the inspector. */
  equipment?: string[];
  /** Live values worth watching. */
  tags?: string[];
  /** Lowest role the task needs. */
  needs?: 'operate' | 'engineer';
  action?: StepAction;
  task?: { text: string; check: (c: LearnContext) => boolean };
}

export interface Quiz {
  question: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Lesson {
  id: string;
  title: string;
  goal: string;
  steps: LessonStep[];
  quiz: Quiz;
}

export interface Chapter {
  id: string;
  title: string;
  summary: string;
  lessons: Lesson[];
}

const val = (c: LearnContext, tag: string) => Number(c.snap.values[tag]?.value ?? NaN);
const state = (c: LearnContext, id: string) => c.snap.equipment[id]?.state;
const hasFault = (c: LearnContext, id: string) => (c.snap.equipment[id]?.activeFaults.length ?? 0) > 0;
const unacked = (c: LearnContext, key: string) =>
  c.snap.alarms.some((a) => a.key === key && (a.state === 'ACTIVE_UNACK' || a.state === 'CLEARED_UNACK'));

/** Normal production: nothing injected, all process drives running on the utility supply, controllers in AUTO. */
export const plantIsNormal = (c: LearnContext) =>
  Object.values(c.snap.equipment).every((e) => e.activeFaults.length === 0) &&
  ['M-101', 'M-201', 'AG-301', 'P-401', 'C-401'].every((id) => state(c, id) === 'RUNNING') &&
  state(c, 'ATS-01') === 'UTILITY' &&
  state(c, 'LIC-202') === 'AUTO' &&
  state(c, 'TIC-301') === 'AUTO';

const startNormal: LessonStep = {
  title: 'Start from a healthy plant',
  body: [
    'A fault is easiest to understand when everything else is normal. If you changed something earlier, reset the plant first.',
    'A reset puts all equipment back into normal production and restarts the simulation clock.',
  ],
  needs: 'engineer',
  action: { kind: 'reset' },
  task: { text: 'Have the plant in normal production with no faults.', check: plantIsNormal },
};

export const CHAPTERS: Chapter[] = [
  {
    id: 'platform',
    title: 'Use the platform',
    summary: 'Learn the screens first, so you know where to look when the plant changes.',
    lessons: [
      {
        id: 'tour',
        title: 'Find your way around',
        goal: 'Know what the menu and the top bar show, and choose a role.',
        steps: [
          {
            title: 'What you are looking at',
            body: [
              'Northfield Smart Plant is a small factory that exists only in software. It has a power supply, motors, a water system, a production line, a heated vessel and the utilities that support them.',
              'A simulation engine calculates the plant many times a second. Nothing here is connected to real equipment, so you can stop, start and break things safely.',
              'Plant Overview is the summary: power demand, production rate, and one card per department.',
            ],
            page: '/',
            tags: ['BUS01_P', 'CV101_RATE'],
          },
          {
            title: 'How the menu is grouped',
            body: [
              'Plant shows the whole site. Departments shows one area at a time. Monitoring holds alarms and trends.',
              'Learn holds this course and the Simulation Lab, where you create faults on purpose. System holds the equipment list, settings and the reference documentation.',
            ],
          },
          {
            title: 'Read the top bar',
            body: [
              'The clock is simulated time, and the number beside it is the speed. At 10x, ten simulated seconds pass each real second.',
              'The triangle button counts active and unacknowledged alarms. Select it at any time to open the alarm page.',
            ],
          },
          {
            title: 'Choose your role',
            body: [
              'A Viewer can only look. An Operator can run equipment and acknowledge alarms. A Simulation Engineer can also inject faults and change the speed. An Administrator can also edit equipment and alarm limits.',
              'The engine refuses commands your role may not send. If a button is grey, check your role first.',
            ],
            needs: 'operate',
            task: { text: 'Choose Operator or a higher role in the top bar.', check: (c) => c.role !== 'Viewer' },
          },
        ],
        quiz: {
          question: 'You want to inject a fault, but the button is grey. What is the most likely reason?',
          options: [
            'The plant is already broken',
            'Your role is below Simulation Engineer',
            'Faults only work at 1x speed',
          ],
          answer: 1,
          why: 'Fault injection, scenarios and speed control need the Simulation Engineer role or higher.',
        },
      },
      {
        id: 'twin',
        title: 'Read the digital twin',
        goal: 'Find any equipment, see its live values and trace what it depends on.',
        steps: [
          {
            title: 'Open the digital twin',
            body: [
              'The Digital Twin is a drawing of the whole process. Moving belts, pumps and levels all follow the simulation.',
              'Each symbol has an ID. The letters say what it is, such as M for motor, P for pump and T for tank. The number groups equipment by area.',
            ],
            page: '/twin',
            task: { text: 'Open the Digital Twin page.', check: (c) => c.path === '/twin' },
          },
          {
            title: 'Inspect one motor',
            body: [
              'Select a symbol to open the inspector. It shows the state, live values, ratings and, if your role allows it, the controls.',
              'M-101 is the motor that drives the conveyor.',
            ],
            page: '/twin',
            equipment: ['M-101'],
            task: { text: 'Select M-101 to open its inspector.', check: (c) => c.selected === 'M-101' },
          },
          {
            title: 'Trace the connections',
            body: [
              'The inspector lists what is connected upstream and downstream. Upstream equipment feeds this item. Downstream equipment stops if this item stops.',
              'This is the most useful habit in the whole course. When something stops, look upstream for the cause.',
            ],
            equipment: ['CV-101'],
            task: {
              text: 'From the Connected list, go from M-101 to the conveyor CV-101.',
              check: (c) => c.selected === 'CV-101',
            },
          },
          {
            title: 'Read states without relying on colour',
            body: [
              'Every state has a colour, a symbol and a word: a filled circle for running, an empty circle for stopped, a cross for a fault and a question mark for unknown.',
              'Breakers follow the control-room convention, which can surprise beginners: red means closed and live, green means open.',
            ],
            page: '/twin',
            equipment: ['CB-01'],
          },
          {
            title: 'See the same plant in 3D',
            body: [
              'The 3D Plant page shows the same equipment with the same live data. Use it to learn what the symbols look like in a real building.',
            ],
            page: '/plant-3d',
          },
        ],
        quiz: {
          question: 'The conveyor CV-101 has stopped. Where should you look first?',
          options: [
            'Upstream, at the motor and drive that feed it',
            'Downstream, at the product counter',
            'At the water tanks',
          ],
          answer: 0,
          why: 'CV-101 is driven by M-101, which is fed by VFD-101 and MCC-01. A stop usually comes from upstream.',
        },
      },
      {
        id: 'data',
        title: 'Read values, trends and alarms',
        goal: 'Judge whether a value can be trusted, see how it changed, and respond to an alarm.',
        steps: [
          {
            title: 'A value and its quality',
            body: [
              'A signal is called a tag. LT202_LEVEL is the level in tank T-202, read by its transmitter.',
              'Some values are measured, some are calculated from other values, and some are estimated. Quality tells you if you can trust the value: GOOD means yes, BAD means do not act on it.',
            ],
            page: '/instrumentation',
            tags: ['LT202_LEVEL', 'M101_THERMAL'],
          },
          {
            title: 'See how a value changed',
            body: [
              'One number tells you what is happening now. A trend tells you where it is going, which matters more.',
              'Trends & Analytics puts up to six measurements on one time axis, so you can see which one moved first.',
            ],
            page: '/trends',
            task: { text: 'Open Trends & Analytics.', check: (c) => c.path === '/trends' },
          },
          {
            title: 'What an alarm asks of you',
            body: [
              'An alarm says that something needs a person. Priority runs from Low to Critical.',
              'Acknowledging means "I have seen this". It does not fix anything: the alarm stays active until the condition goes away.',
              'The event log on the same page records commands, protections and faults in order. It is the best place to rebuild what happened.',
            ],
            page: '/alarms',
            task: { text: 'Open Alarms & Events.', check: (c) => c.path === '/alarms' },
          },
        ],
        quiz: {
          question: 'You acknowledge a high temperature alarm. What happens to the temperature?',
          options: [
            'It returns to normal',
            'Nothing: the cause still has to be fixed',
            'The equipment stops automatically',
          ],
          answer: 1,
          why: 'Acknowledging only records that someone has seen the alarm. The process does not change.',
        },
      },
    ],
  },
  {
    id: 'plant',
    title: 'How the plant works',
    summary: 'Follow power, products, water and heat through the plant, one department at a time.',
    lessons: [
      {
        id: 'power',
        title: 'Follow the electrical power',
        goal: 'Explain how power reaches every machine.',
        steps: [
          {
            title: 'From the grid to the bus',
            body: [
              'The utility supplies 11,000 V at GRID-01. Transformer TX-01 lowers it to 400 V, and breaker CB-01 connects it to the main bus, BUS-01.',
              'The bus is a shared connection point. Everything in the plant takes its power from it, so if the bus is dead, the plant stops.',
            ],
            page: '/electrical',
            equipment: ['GRID-01', 'TX-01', 'CB-01', 'BUS-01'],
            tags: ['BUS01_VLL', 'BUS01_FREQ'],
            task: { text: 'Open the Electrical Power page.', check: (c) => c.path === '/electrical' },
          },
          {
            title: 'Loads add up',
            body: [
              'The bus power is the sum of all running loads: motors, pumps, the compressor, and lighting. In normal production it is about 60 kW.',
              'It rises and falls as the compressor loads and unloads. That is normal.',
            ],
            page: '/electrical',
            tags: ['BUS01_P', 'M101_PIN', 'M201_PIN', 'C401_KW'],
          },
          {
            title: 'Why the transformer matters',
            body: [
              'TX-01 is rated 250 kVA and normally runs at under a third of that. Too much load heats it slowly.',
              'If its thermal state reaches 115 %, protection opens CB-01 to save the transformer. That also stops the plant.',
            ],
            page: '/electrical',
            equipment: ['TX-01'],
            tags: ['TX01_LOAD', 'TX01_THERMAL'],
          },
        ],
        quiz: {
          question: 'What does CB-01 do?',
          options: [
            'Lowers 11,000 V to 400 V',
            'Connects or disconnects the transformer and the main bus',
            'Controls motor speed',
          ],
          answer: 1,
          why: 'CB-01 is the main breaker between TX-01 and BUS-01. The transformer changes the voltage.',
        },
      },
      {
        id: 'line',
        title: 'Drive the production line',
        goal: 'See how electrical frequency becomes motor speed, belt speed and output.',
        steps: [
          {
            title: 'From motor to product',
            body: [
              'VFD-101 is a variable-frequency drive. It feeds motor M-101, which moves the 6 m conveyor CV-101.',
              'Products pass the inspection eye PE-101, rejects are pushed off by DV-101, and good units are counted by PE-102.',
            ],
            page: '/production',
            equipment: ['VFD-101', 'M-101', 'CV-101', 'DV-101'],
          },
          {
            title: 'Slow the line down',
            body: [
              'Motor speed follows the supply frequency. For this 4-pole motor the synchronous speed is 120 × frequency ÷ 4, so 50 Hz gives 1,500 rpm.',
              'The real speed is slightly lower. The difference is called slip, and it grows with load.',
            ],
            page: '/motors',
            equipment: ['M-101'],
            tags: ['VFD101_FOUT', 'M101_SYNC', 'M101_SPEED'],
            needs: 'operate',
            task: {
              text: 'In the M-101 inspector, set the VFD frequency reference to 30 Hz and press Apply.',
              check: (c) => state(c, 'M-101') === 'RUNNING' && val(c, 'VFD101_FOUT') > 28 && val(c, 'VFD101_FOUT') < 32,
            },
          },
          {
            title: 'Watch production follow',
            body: [
              'The belt now moves at about 0.3 m/s instead of 0.5 m/s. The production rate counts the last 60 seconds, so it takes a minute to settle at its new, lower value.',
              'Power falls too, because the motor does less work each second.',
            ],
            page: '/production',
            tags: ['CV101_SPEED', 'CV101_RATE', 'M101_PIN'],
          },
          {
            title: 'Return to full speed',
            body: ['Always leave the plant as you found it. The drive ramps the motor up smoothly.'],
            page: '/motors',
            equipment: ['M-101'],
            tags: ['M101_SPEED', 'CV101_SPEED'],
            needs: 'operate',
            task: {
              text: 'Set the VFD frequency reference back to 50 Hz.',
              check: (c) => state(c, 'M-101') === 'RUNNING' && val(c, 'VFD101_FOUT') > 49,
            },
          },
        ],
        quiz: {
          question: 'At 40 Hz, what is the synchronous speed of this 4-pole motor?',
          options: ['800 rpm', '1,200 rpm', '1,500 rpm'],
          answer: 1,
          why: '120 × 40 ÷ 4 = 1,200 rpm. The motor itself turns slightly slower because of slip.',
        },
      },
      {
        id: 'water',
        title: 'Move and control water',
        goal: 'Understand a pump, a valve and a control loop working together.',
        steps: [
          {
            title: 'Two tanks and a pump',
            body: [
              'Pump P-201 moves water from source tank T-201 to process tank T-202. The process takes a steady 15 m³/h out of T-202.',
              'Make-up valve XV-200 refills T-201: it opens below 50 % and closes above 75 %.',
            ],
            page: '/fluid',
            equipment: ['T-201', 'P-201', 'T-202'],
            tags: ['LT201_LEVEL', 'FT201_FLOW', 'LT202_LEVEL'],
          },
          {
            title: 'The controller does the work',
            body: [
              'Controller LIC-202 compares the level in T-202 with its setpoint and moves valve XV-201 to correct the difference. Measure, compare, correct: this is a control loop.',
              'When you raise the setpoint, the valve opens almost fully. The level rises slowly because the tank is large.',
            ],
            page: '/fluid',
            equipment: ['LIC-202'],
            tags: ['LIC202_SP', 'LT202_LEVEL', 'XV201_POS'],
            needs: 'operate',
            task: {
              text: 'Set the T-202 level setpoint to 70 %.',
              check: (c) => val(c, 'LIC202_SP') >= 69 && val(c, 'LIC202_SP') <= 71,
            },
          },
          {
            title: 'Take manual control',
            body: [
              'In MANUAL the controller lets go and you position the valve yourself. Operators do this when a sensor fails or during maintenance.',
              'With the valve nearly closed, flow falls and pressure rises: the pump keeps pushing against a smaller opening.',
            ],
            page: '/fluid',
            equipment: ['LIC-202'],
            tags: ['XV201_POS', 'FT201_FLOW', 'PT201_PRESS'],
            needs: 'operate',
            task: {
              text: 'Switch LIC-202 to MANUAL, then set the XV-201 position to 20 %.',
              check: (c) => state(c, 'LIC-202') === 'MANUAL' && val(c, 'XV201_POS') <= 25,
            },
          },
          {
            title: 'Give control back',
            body: [
              'In MANUAL nobody protects the level except you. Return to AUTO as soon as you can. The controller continues from the current valve position, so nothing jumps.',
            ],
            page: '/fluid',
            equipment: ['LIC-202'],
            tags: ['LT202_LEVEL', 'LIC202_SP', 'XV201_POS'],
            needs: 'operate',
            task: {
              text: 'Switch LIC-202 to AUTO and set the level setpoint back to 60 %.',
              check: (c) => state(c, 'LIC-202') === 'AUTO' && Math.abs(val(c, 'LIC202_SP') - 60) <= 1,
            },
          },
        ],
        quiz: {
          question: 'XV-201 is moved towards closed while P-201 runs. What happens?',
          options: ['Flow rises and pressure falls', 'Flow and pressure both fall', 'Flow falls and pressure rises'],
          answer: 2,
          why: 'A smaller opening lets less water through, so the pump works at a higher pressure.',
        },
      },
      {
        id: 'heat',
        title: 'Hold a temperature',
        goal: 'Read a heat balance and see one controller use both heating and cooling.',
        steps: [
          {
            title: 'A vessel that heats itself',
            body: [
              'TK-301 holds a process at 60 °C. While agitator AG-301 runs, the process itself releases about 20 kW of heat.',
              'So in normal production the vessel needs cooling, not heating. Cooling water flows through its jacket, controlled by valve TCV-301.',
            ],
            page: '/thermal',
            equipment: ['TK-301', 'AG-301'],
            tags: ['TT301_TEMP', 'TK301_QPROC', 'TK301_QCOOL', 'TK301_QLOSS'],
          },
          {
            title: 'One controller, two tools',
            body: [
              'TIC-301 has one output, split in two. The lower half opens the cooling valve. The upper half drives heater H-301. This is called split range.',
              'It means the plant never heats and cools at the same time.',
            ],
            page: '/thermal',
            equipment: ['TIC-301', 'TCV-301', 'H-301'],
            tags: ['TIC301_OUT', 'TCV301_POS', 'H301_POWER'],
          },
          {
            title: 'Ask for a lower temperature',
            body: [
              'Lower the setpoint and the cooling valve opens fully at once. The temperature follows slowly, by roughly 1 to 2 °C per simulated minute.',
              'A Simulation Engineer can raise the speed in the top bar to see the whole curve sooner.',
            ],
            page: '/thermal',
            equipment: ['TIC-301'],
            tags: ['TIC301_SP', 'TT301_TEMP', 'TCV301_POS'],
            needs: 'operate',
            task: {
              text: 'Set the TK-301 temperature setpoint to 50 °C and wait for TCV-301 to open past 90 %.',
              check: (c) => Math.abs(val(c, 'TIC301_SP') - 50) <= 1 && val(c, 'TCV301_POS') > 90,
            },
          },
          {
            title: 'Return to 60 °C',
            body: [
              'Raise the setpoint again. The cooling valve closes, and the heater may help for a while until the process heat is enough on its own.',
            ],
            page: '/thermal',
            equipment: ['TIC-301'],
            tags: ['TT301_TEMP', 'TCV301_POS', 'H301_POWER'],
            needs: 'operate',
            task: {
              text: 'Set the temperature setpoint back to 60 °C.',
              check: (c) => Math.abs(val(c, 'TIC301_SP') - 60) <= 1,
            },
          },
        ],
        quiz: {
          question: 'Why is heater H-301 normally off while the vessel runs at 60 °C?',
          options: [
            'The process releases its own heat, so the vessel needs cooling',
            'The heater is broken in the baseline',
            'The agitator blocks it',
          ],
          answer: 0,
          why: 'The process releases about 20 kW while AG-301 runs. TIC-301 removes that heat with cooling water.',
        },
      },
      {
        id: 'utilities',
        title: 'Know the support systems',
        goal: 'See how air, cooling water and standby power keep the rest running.',
        steps: [
          {
            title: 'Compressed air',
            body: [
              'Compressor C-401 keeps receiver R-401 between 6.5 and 7.5 bar. It loads when the pressure is low and unloads when it is high.',
              'The reject diverter DV-101 needs at least 4 bar. Lose the air and bad products stay on the line, even though the line keeps running.',
            ],
            page: '/utilities',
            equipment: ['C-401', 'R-401', 'DV-101'],
            tags: ['PT401_PRESS', 'C401_KW'],
          },
          {
            title: 'Cooling water',
            body: [
              'Pump P-401 circulates water, and cooling tower CT-401 cools it. The water serves both the vessel jacket and the compressor.',
              'Two departments depend on this one pump. You will see what that means in the cooling failure lesson.',
            ],
            page: '/utilities',
            equipment: ['P-401', 'CT-401'],
            tags: ['FT401_FLOW', 'TT401_SUPPLY', 'TT402_RETURN'],
          },
          {
            title: 'Test the standby generator',
            body: [
              'G-01 is a diesel generator. ATS-01, the automatic transfer switch, starts it when the utility fails.',
              'Plants test their generator regularly, without a real power cut, because a generator that fails to start is only noticed when it is needed. In a test run it does not take over the bus.',
            ],
            page: '/utilities',
            equipment: ['G-01'],
            tags: ['G01_VLL', 'G01_FUEL'],
            needs: 'operate',
            task: {
              text: 'Press Test run on G-01 and wait until it is RUNNING (about 10 simulated seconds).',
              check: (c) => state(c, 'G-01') === 'RUNNING',
            },
          },
          {
            title: 'End the test',
            body: [
              'After a stop the engine runs without load for 30 seconds to cool down. Then it returns to STANDBY.',
            ],
            page: '/utilities',
            equipment: ['G-01'],
            needs: 'operate',
            task: {
              text: 'Stop G-01.',
              check: (c) => state(c, 'G-01') === 'COOLDOWN' || state(c, 'G-01') === 'STANDBY',
            },
          },
        ],
        quiz: {
          question: 'Someone opens CB-01 and the bus goes dead. Does the generator start?',
          options: ['Yes, because the bus is dead', 'No, because the utility supply is still healthy', 'Only at night'],
          answer: 1,
          why: 'ATS-01 watches the utility supply ahead of CB-01. An open breaker is not a utility failure.',
        },
      },
      {
        id: 'control',
        title: 'Understand control and interlocks',
        goal: 'Tell apart a command, a permissive and an interlock.',
        steps: [
          {
            title: 'The controller behind the screens',
            body: [
              'PLC-01 is the industrial computer that runs the control logic, ten times a second. The screens you use only show its data and send it commands.',
              'If the screens lose contact with it, the plant keeps running under PLC control, but you can no longer see fresh values or send commands.',
            ],
            page: '/instrumentation',
            equipment: ['PLC-01'],
          },
          {
            title: 'Permissives and interlocks',
            body: [
              'A permissive must be true before equipment may start. For example, P-201 cannot start if T-201 is below 10 %.',
              'An interlock stops equipment that is already running. For example, P-201 stops if T-202 reaches 95 %.',
              'Neither is an obstacle to work around. When one acts, find out what it is protecting.',
            ],
            equipment: ['P-201'],
          },
          {
            title: 'Use the emergency stop',
            body: [
              'The line E-stop cuts the drive and the belt coasts to rest. It latches: the line stays blocked until someone resets it on purpose.',
              'Watch the alarm counter in the top bar as well. An emergency stop raises a Critical alarm.',
            ],
            page: '/production',
            equipment: ['CV-101'],
            tags: ['M101_SPEED', 'CV101_RATE'],
            needs: 'operate',
            task: {
              text: 'Press E-stop on Line 1 (CV-101).',
              check: (c) => state(c, 'CV-101') === 'E-STOP',
            },
          },
          {
            title: 'Reset and restart',
            body: [
              'Resetting only removes the block. The line does not start by itself, because someone could still be working on it. Starting is a separate decision.',
              'If the start is refused because the motor is still stopping, wait a few seconds and try again.',
            ],
            page: '/production',
            equipment: ['CV-101'],
            tags: ['M101_SPEED'],
            needs: 'operate',
            task: {
              text: 'Press Reset E-stop, then Start line, and wait until M-101 is RUNNING.',
              check: (c) => state(c, 'M-101') === 'RUNNING' && state(c, 'CV-101') === 'RUNNING',
            },
          },
        ],
        quiz: {
          question: 'P-201 is running and stops by itself when T-202 reaches 95 %. What acted?',
          options: ['A permissive', 'An interlock', 'An operator command'],
          answer: 1,
          why: 'An interlock stops running equipment. A permissive only decides whether it may start.',
        },
      },
    ],
  },
  {
    id: 'faults',
    title: 'Handle problems',
    summary:
      'Break the plant on purpose, find the cause, and bring it back. These lessons use the Simulation Engineer role.',
    lessons: [
      {
        id: 'overload',
        title: 'Recover from a motor trip',
        goal: 'Follow a fault from first sign to safe restart.',
        steps: [
          startNormal,
          {
            title: 'Overload the conveyor',
            body: [
              'This scenario adds a heavy mechanical load to M-101 after five simulated seconds.',
              'Before you start it, make a prediction: which value will change first, current or temperature?',
            ],
            page: '/motors',
            needs: 'engineer',
            action: { kind: 'scenario', id: 'motor-overload' },
            task: { text: 'Start the motor overload scenario.', check: (c) => hasFault(c, 'M-101') },
          },
          {
            title: 'Watch it develop',
            body: [
              'Current jumps at once. The thermal state climbs slowly, because heat takes time to build up.',
              'A pre-alarm appears at 85 %. In a real plant this is your chance to act. At 100 % the overload relay trips the motor, about a minute after the start.',
            ],
            page: '/motors',
            equipment: ['M-101'],
            tags: ['M101_CURRENT', 'M101_THERMAL', 'M101_SPEED'],
            task: { text: 'Wait until M-101 is TRIPPED.', check: (c) => state(c, 'M-101') === 'TRIPPED' },
          },
          {
            title: 'Read and acknowledge the alarms',
            body: [
              'Look at the order in the event log: fault, pre-alarm, trip. The conveyor stopped because the motor tripped, so the conveyor is not the problem.',
            ],
            page: '/alarms',
            needs: 'operate',
            task: {
              text: 'Acknowledge the M-101 overload trip alarm.',
              check: (c) => state(c, 'M-101') === 'TRIPPED' && !unacked(c, 'M-101.OVERLOAD_TRIP'),
            },
          },
          {
            title: 'Remove the cause',
            body: [
              'Never reset before you fix the cause, or the motor trips again. Here, clearing the scenario takes the place of the repair.',
            ],
            needs: 'engineer',
            action: { kind: 'clear-scenario' },
            task: { text: 'Clear the overload fault.', check: (c) => !hasFault(c, 'M-101') },
          },
          {
            title: 'Reset and restart',
            body: [
              'The reset is refused until the thermal state is below 60 %. That takes about another minute. The protection is making sure the motor has cooled.',
            ],
            page: '/motors',
            equipment: ['M-101'],
            tags: ['M101_THERMAL', 'M101_SPEED', 'CV101_RATE'],
            needs: 'operate',
            task: {
              text: 'Reset M-101 when it has cooled, then start it.',
              check: (c) => state(c, 'M-101') === 'RUNNING' && !hasFault(c, 'M-101'),
            },
          },
        ],
        quiz: {
          question: 'A motor tripped on overload. What is the right order?',
          options: [
            'Reset, start, then look at the alarms',
            'Find and fix the cause, let it cool, reset, start',
            'Raise the trip limit, then start',
          ],
          answer: 1,
          why: 'The trip protected the motor. Restarting without removing the cause only heats it again.',
        },
      },
      {
        id: 'power-cut',
        title: 'Ride through a power cut',
        goal: 'See the generator take over and restart the process yourself.',
        steps: [
          startNormal,
          {
            title: 'Cut the utility supply',
            body: [
              'With ATS-01 in AUTO, the plant should recover part of its supply without help. Watch how long that takes: every second matters to a process.',
            ],
            page: '/utilities',
            equipment: ['GRID-01'],
            needs: 'engineer',
            task: {
              text: 'Press Cut utility supply and confirm.',
              check: (c) => c.snap.equipment['GRID-01']?.activeFaults.includes('GRID_FAILURE') ?? false,
            },
          },
          {
            title: 'Wait for the generator',
            body: [
              'The bus goes dead. G-01 waits 2 seconds, cranks for 5, ramps up for 4, and ATS-01 transfers 2 seconds later. That makes about 13 seconds.',
            ],
            page: '/utilities',
            equipment: ['G-01', 'ATS-01'],
            tags: ['BUS01_VLL', 'G01_KW'],
            task: { text: 'Wait until ATS-01 shows GENERATOR.', check: (c) => state(c, 'ATS-01') === 'GENERATOR' },
          },
          {
            title: 'Restart the process',
            body: [
              'Cooling water and compressed air come back by themselves. The conveyor, the transfer pump and the agitator do not: process machines must not start unexpectedly.',
              'Start the pump first, because the process keeps draining T-202. The agitator needs cooling water, so it goes last.',
              'A motor cannot be started while it is still slowing down. If a start is refused, wait until its state is STOPPED and try again.',
            ],
            page: '/twin',
            equipment: ['P-201', 'M-101', 'AG-301'],
            tags: ['G01_LOAD', 'BUS01_P'],
            needs: 'operate',
            task: {
              text: 'Start P-201, M-101 and AG-301.',
              check: (c) => ['M-201', 'M-101', 'AG-301'].every((id) => state(c, id) === 'RUNNING'),
            },
          },
          {
            title: 'Bring the utility back',
            body: [
              'ATS-01 waits for 10 seconds of healthy supply before it transfers back, so it does not react to a brief return. G-01 then cools down.',
            ],
            page: '/utilities',
            equipment: ['GRID-01', 'ATS-01'],
            needs: 'engineer',
            task: {
              text: 'Press Restore utility supply and wait until ATS-01 shows UTILITY.',
              check: (c) => !hasFault(c, 'GRID-01') && state(c, 'ATS-01') === 'UTILITY',
            },
          },
        ],
        quiz: {
          question: 'Power is back from the generator, but the conveyor is still stopped. Why?',
          options: [
            'The generator is too small for it',
            'Process motors need an operator to restart them',
            'The conveyor motor was damaged',
          ],
          answer: 1,
          why: 'A machine that starts by itself after a power cut can injure someone. Only the utility drives restart automatically.',
        },
      },
      {
        id: 'sensor',
        title: 'Spot a lying sensor',
        goal: 'Separate a bad measurement from a real process problem.',
        steps: [
          startNormal,
          {
            title: 'Break the level transmitter',
            body: ['This scenario makes LT-202 fail. The screen will say that T-202 is empty.'],
            page: '/fluid',
            needs: 'engineer',
            action: { kind: 'scenario', id: 'sensor-failure' },
            task: { text: 'Start the sensor failure scenario.', check: (c) => hasFault(c, 'T-202') },
          },
          {
            title: 'Is the tank really empty?',
            body: [
              'The transmitter reads 0 %, but a 10 m³ tank cannot empty in an instant. The flow is also unchanged. The other evidence does not agree with this sensor.',
              'The second value here is the true level from the simulation. A real plant does not have that, so you compare with other instruments.',
            ],
            page: '/fluid',
            tags: ['LT202_LEVEL', 'T202_LEVEL_TRUE', 'FT201_FLOW'],
          },
          {
            title: 'What the controller did',
            body: [
              'LIC-202 saw the BAD quality and went to HOLD: it keeps the valve where it was. If it had believed the 0 %, it would have opened the valve fully and flooded the tank.',
            ],
            equipment: ['LIC-202'],
            tags: ['LIC202_OUT', 'XV201_POS'],
            task: { text: 'Select LIC-202 and find its HOLD state.', check: (c) => c.selected === 'LIC-202' },
          },
          {
            title: 'Repair the sensor',
            body: ['Clear the scenario to replace the transmitter. LIC-202 returns to AUTO without any help.'],
            needs: 'engineer',
            action: { kind: 'clear-scenario' },
            tags: ['LT202_LEVEL', 'T202_LEVEL_TRUE'],
            task: {
              text: 'Clear the sensor fault and see LIC-202 return to AUTO.',
              check: (c) => !hasFault(c, 'T-202') && state(c, 'LIC-202') === 'AUTO',
            },
          },
        ],
        quiz: {
          question: 'A tank level drops from 60 % to 0 % in one second. What is most likely?',
          options: ['The tank drained', 'The sensor or its signal failed', 'The pump sped up'],
          answer: 1,
          why: 'Real levels change slowly. A sudden jump with BAD quality points to the instrument.',
        },
      },
      {
        id: 'cooling',
        title: 'Trace a chain of failures',
        goal: 'Find one root cause behind many alarms.',
        steps: [
          startNormal,
          {
            title: 'Stop the cooling water',
            body: [
              'Pump P-401 will fail. This fault develops over about 12 simulated minutes, so set the speed to 10x in the top bar.',
            ],
            page: '/utilities',
            needs: 'engineer',
            action: { kind: 'scenario', id: 'cooling-failure' },
            task: { text: 'Start the cooling failure scenario.', check: (c) => hasFault(c, 'P-401') },
          },
          {
            title: 'The first effect',
            body: [
              'Flow drops to zero in seconds. About two minutes later the compressor trips, because it needs cooling water too.',
              'From then on air pressure falls slowly.',
            ],
            page: '/utilities',
            equipment: ['P-401', 'C-401'],
            tags: ['FT401_FLOW', 'PT401_PRESS'],
            task: { text: 'Wait until C-401 is TRIPPED.', check: (c) => state(c, 'C-401') === 'TRIPPED' },
          },
          {
            title: 'The slow effect',
            body: [
              'The vessel still makes 20 kW of heat that cannot leave. TIC-301 opens the cooling valve fully, but there is no water in it.',
              'At 70 °C you get an alarm. At 80 °C an independent switch, TSHH-301, stops the agitator, which stops the heat.',
            ],
            page: '/thermal',
            equipment: ['TK-301', 'AG-301'],
            tags: ['TT301_TEMP', 'TCV301_POS', 'TK301_QPROC'],
            task: {
              text: 'Wait until the high-high temperature switch stops AG-301.',
              check: (c) => hasFault(c, 'P-401') && ['STOPPING', 'STOPPED'].includes(state(c, 'AG-301') ?? ''),
            },
          },
          {
            title: 'Find the root cause',
            body: [
              'You now have several alarms: no flow, compressor trip, low air pressure and high temperature. They all come from one pump.',
              'Sort by time and look for the first alarm. Then ask what the affected equipment has in common.',
            ],
            page: '/alarms',
            task: { text: 'Open Alarms & Events and find the first alarm.', check: (c) => c.path === '/alarms' },
          },
          {
            title: 'Bring the plant back',
            body: [
              'A full recovery means repairing the pump, resetting the compressor, waiting for the vessel to cool and restarting the agitator. You can try that by hand, or reset the simulation.',
              'Remember to set the speed back to 1x.',
            ],
            needs: 'engineer',
            action: { kind: 'reset' },
            task: { text: 'Return the plant to normal production.', check: plantIsNormal },
          },
        ],
        quiz: {
          question: 'Low air pressure and a hot vessel are alarming together. What do they share?',
          options: ['The conveyor motor', 'Cooling water from P-401', 'The level controller'],
          answer: 1,
          why: 'Both the compressor and the vessel jacket are cooled by the water that P-401 circulates.',
        },
      },
      {
        id: 'experiment',
        title: 'Run your own experiment',
        goal: 'Use the Simulation Lab to answer your own questions.',
        steps: [
          {
            title: 'Predict before you run',
            body: [
              'Open the Simulation Lab and pick a scenario you have not tried. Read the description, but not the expected behaviour yet.',
              'Write down what you think will happen: which value moves first, which protection acts, and what stops.',
            ],
            page: '/lab',
            task: { text: 'Open the Simulation Lab.', check: (c) => c.path === '/lab' },
          },
          {
            title: 'Run it and compare',
            body: [
              'Start the scenario and follow its key measurements. Then compare what happened with your prediction.',
              'The places where you were wrong show you what to learn next.',
            ],
            page: '/lab',
            needs: 'engineer',
            task: { text: 'Start any scenario.', check: (c) => c.snap.scenario?.status === 'RUNNING' },
          },
          {
            title: 'Keep the result',
            body: [
              'The lab stores each run, so you can compare two runs on one chart and export a report.',
              'For reference, the Documentation page lists every alarm, interlock and component.',
            ],
            page: '/docs',
          },
        ],
        quiz: {
          question: 'What makes a simulation run most useful for learning?',
          options: [
            'Running it at the highest speed',
            'Predicting the result first, then comparing',
            'Injecting every fault at once',
          ],
          answer: 1,
          why: 'A prediction shows you where your understanding of the plant does not match how it behaves.',
        },
      },
    ],
  },
];

export const LESSONS: Lesson[] = CHAPTERS.flatMap((c) => c.lessons);
export const lessonById = (id: string | undefined) => LESSONS.find((l) => l.id === id);

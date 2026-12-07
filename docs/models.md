# Engineering models

All models run in the simulation engine (`sim/`), inside a Web Worker, with a fixed step of **0.1 s** on a monotonic simulation clock. Values are SI unless the name says otherwise. Plant parameters live in `sim/plant/config.ts`; change that file to change the plant.

These are **reduced-order training models**, not certified design tools. Thermal time constants are shortened (about 10x) so faults develop in minutes rather than hours.

## Induction motors (M-101, M-201) — `sim/models/motor.ts`

| Quantity            | Equation                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Synchronous speed   | `Ns = 120 · f / P` (rpm)                                                                                           |
| Rated torque        | `Tr = Pr / ωr`                                                                                                     |
| Torque–slip (Kloss) | `T = 2 · Tmax / (s/sk + sk/s) · (V/Vr)²`, with slip `s` in **slip rpm** so one curve serves DOL and V/f VFD supply |
| Stator current      | `I = √(I0² + Ir²) · V/Vr`, rotor current scaled with slip                                                          |
| Mechanics           | `J · dω/dt = Tm − Tload − Tfriction`, 20 sub-steps per engine step                                                 |
| Power               | `Pmech = T · ω`, `Pin = Pmech + copper loss ∝ I² + core loss ∝ V²`                                                 |
| Thermal (I²t)       | `dθ/dt = (100 · (I / Ipickup)² − θ) / τ`, cooling with `2τ` when stopped                                           |

Protection: the overload relay trips at θ ≥ 100 % and may be reset below 60 %. Pickup is 1.15 × rated current, so steady rated load settles near 76 %.

| Parameter        | M-101 (conveyor)                       | M-201 (pump)                         |
| ---------------- | -------------------------------------- | ------------------------------------ |
| Rating           | 11 kW, 400 V, 21.5 A, 4-pole, 1465 rpm | 4 kW, 400 V, 7.9 A, 2-pole, 2905 rpm |
| Breakdown torque | 2.6 pu                                 | 2.8 pu                               |
| Inertia          | 1.4 kg·m² (incl. belt)                 | 0.06 kg·m²                           |
| Thermal τ        | 60 s                                   | 240 s                                |

Valid range: 0 to 1.1 × Ns, 0.7 to 1.15 pu voltage, 5 to 60 Hz. DOL inrush lands at 4 to 8 × rated current.

## VFD-101

V/f inverter. Reference 10 to 50 Hz, 5 s accel and decel ramps. Stall prevention holds the ramp when current exceeds 1.5 × rated. Bus voltage below 0.8 pu faults the drive (UV fault, reset required).

## Pump P-201 and pipework — `sim/models/pump.ts`

- Pump curve (affinity law): `Hp(Q, n) = H0 · (n/n0)² − kp · Q²`, H0 = 32 m.
- System curve: `Hs(Q) = Hstatic + (kpipe + kvalve(x)) · Q²`, Hstatic = 4 m, valve resistance quadratic in opening `x`.
- Operating point: intersection of the two, approached with a 1.2 s first-order lag.
- Hydraulic power `ρ g Q H`, shaft power `/ η` (η = 0.66). The shaft power becomes M-201 load torque, so throttling changes motor current.
- No flow at zero speed, with XV-201 closed, or with an empty suction tank.

## Tanks T-201 and T-202 — `sim/models/tank.ts`

`A · dh/dt = Qin − Qout`, A = 4 m², height 2.5 m (10 m³). Level is clamped at 0 and overflows at the top. XV-200 make-up (16 m³/h) opens below 50 % and closes above 75 % of T-201. The process draws 15 m³/h from T-202.

## Level control LIC-202 — `sim/control/pid.ts`

Discrete PI (Kp 4, Ti 40 s) from LT-202 to XV-201, output 0 to 100 % with conditional-integration anti-windup and bumpless MANUAL to AUTO transfer. AUTO is refused while LT-202 quality is not GOOD.

## Conveyor CV-101 — `sim/models/conveyor.ts`

6 m belt, 0.5 m/s at 1465 rpm. Products are spaced 0.8 m. PE-101 inspects at 2.5 m, DV-101 diverts rejects at 4.0 m (reject probability 4 %, seeded RNG), PE-102 counts good products at 5.4 m. Belt load is 0.5 pu of M-101 rated torque plus 0.012 pu per product on the belt. A jam is reported when the belt is below 20 % of reference for 3 s.

## Electrical — `sim/models/electrical.ts`

Balanced three-phase bus. `S = √(P² + Q²)`, `I = S / (√3 · V)`. Transformer 250 kVA, 4 % impedance, regulation drop proportional to loading. Transformer thermal accumulator with τ = 120 s; CB-01 trips at 115 %, and may be reset below 80 %. A grid failure de-energizes the bus; motors drop out and coast down.

## Interlocks and permissives

- P-201 start needs MCC-01 energized, T-201 ≥ 10 % and T-202 < 90 %.
- Dry-run protection stops P-201 after 3 s with no suction.
- LSHH-202 is an independent switch at 95 % of T-202 and stops P-201 even if LT-202 has failed.
- M-101 start needs MCC-01 energized and the line E-stop reset.
- Commands are rejected while PLC-01 communication is lost; frozen values are shown with BAD quality.

## Alarms — `sim/alarms/`

Each alarm definition has a threshold, deadband, on-delay and off-delay, and follows the four-state lifecycle `ACTIVE_UNACK → ACTIVE_ACK → CLEARED_ACK`, or `ACTIVE_UNACK → CLEARED_UNACK → CLEARED_ACK`.

## Determinism

The engine is seeded (default 4217, mulberry32). The same seed and the same command sequence give identical results; `sim/__tests__/engine.test.ts` checks this.

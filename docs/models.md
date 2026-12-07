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

Balanced three-phase bus, fed from TX-01 through CB-01 or from G-01 through ATS-01. `S = √(P² + Q²)`, `I = S / (√3 · V)`. Transformer 250 kVA, 4 % impedance, regulation drop proportional to loading. Transformer thermal accumulator with τ = 120 s; CB-01 trips at 115 %, and may be reset below 80 %. A grid failure de-energizes the bus; motors drop out and coast down.

## Thermal process TK-301 — `sim/models/thermal.ts`

Lumped, well-mixed jacketed vessel:

`C · dT/dt = Q_heater + Q_process − Q_cooling − UA_loss · (T − T_amb)`, with `Q_cooling = UA_jacket · (T − T_cw) · valve · √(flow)`.

| Parameter                      | Value                                          |
| ------------------------------ | ---------------------------------------------- |
| Thermal capacity C             | 600 kJ/K (≈ 145 L water, reduced for training) |
| Heater H-301                   | 18 kW, thyristor controlled                    |
| Process heat while AG-301 runs | 20 kW (+25 kW with the OVERTEMPERATURE fault)  |
| UA loss / UA jacket            | 0.05 kW/K / 1.2 kW/K                           |
| TT-301                         | first-order lag 4 s                            |

TIC-301 is a split-range PI (Kp 8 %/K, Ti 200 s): output 0–50 % opens TCV-301 (100 % open at 0), 50–100 % drives the heater, with no overlap. In normal operation the process is exothermic, so the loop cools. A BAD TT-301 holds the output. TSHH-301 (independent, 80 °C, resets below 70 °C) stops AG-301 and locks out the heater. AG-301 needs T < 70 °C and cooling water flow to start.

## Utilities — `sim/models/utilities.ts`

**Compressed air.** Isothermal receiver: `dP/dt = P_atm · (Q_in − Q_out) / V`, V = 1 m³. C-401 delivers 1.2 Nm³/min loaded; it loads below 6.5 bar g and unloads above 7.5 bar g (7.5 kW loaded, 2.4 kW unloaded). Demand 0.55 Nm³/min at 7 bar, proportional to absolute pressure (orifice behaviour); AIR_LEAK adds 0.6 Nm³/min. DV-101 cannot stroke below 4.0 bar g. Without cooling water the compressor trips on discharge temperature after 60 s loaded.

**Cooling water.** P-401 (30 m³/h, 3 kW) with a 3 s flow lag. Tower supply temperature relaxes (τ 90 s) toward `T_wb + 3 + duty / capacity`, wet bulb 20 °C, capacity 5 kW/K with the CT-401 fan and 1.5 kW/K without. Return temperature from `ΔT = Q / (ṁ · cp)`. Duty = jacket duty + 5 kW aftercooler while the compressor is loaded.

**Standby generator G-01 and ATS-01.** 150 kVA, 0.8 PF diesel set. In AUTO, the ATS sends a start signal 2 s after the utility is lost (sensed at the TX-01 secondary, so a CB-01 protection trip does not start the set). Each crank attempt takes 5 s (3 attempts), then 4 s to reach rated voltage and frequency; the ATS transfers 2 s later. It returns to the utility after 10 s of healthy supply and the set cools down for 30 s. Output: `V = 1 − 0.03 · load`, `f = 50 − 0.3 · load` (pu load). Fuel use `0.02 · P_rated + 0.24 · P` L/h, 500 L tank. Overload above 110 % for 5 s trips the generator breaker; a bus short circuit trips it at once. Process motors stay stopped after a transfer; utility drives (P-401, CT-401, C-401) restart by themselves 5 s after the supply returns.

## Historian — `sim/engine/historian.ts`

Runs in the worker. One sample per simulated second (none while PLC comms are lost), aggregated to min / average / max in 10 s buckets (kept 24 h) and 2 min buckets (kept 7 days), stored in IndexedDB per simulation run.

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

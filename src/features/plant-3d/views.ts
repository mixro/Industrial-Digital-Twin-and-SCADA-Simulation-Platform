import type { V3 } from './scene/kit';

export interface View {
  id: string;
  label: string;
  /** Camera position and look-at point in metres. */
  eye: V3;
  target: V3;
}

/** Camera positions offered on the page and visited by the guided tour. */
export const VIEWS: View[] = [
  { id: 'plant', label: 'Whole plant', eye: [21, 17.5, 33], target: [-0.5, 0.5, -2] },
  { id: 'electrical', label: 'Substation', eye: [-16.4, 5.4, -0.4], target: [-22.6, 1.9, -11.8] },
  { id: 'switchroom', label: 'Switchroom', eye: [-7.6, 2.5, -7.4], target: [-9.8, 1.25, -14] },
  { id: 'line', label: 'Production line', eye: [6.6, 3.2, -2.4], target: [2.2, 0.9, -8.2] },
  { id: 'water', label: 'Water transfer', eye: [0.4, 4.8, 15.6], target: [-1.2, 1.7, 5.6] },
  { id: 'thermal', label: 'Heated vessel', eye: [14.4, 3.6, 12.2], target: [14.9, 2.2, 5.2] },
  { id: 'air', label: 'Compressed air', eye: [9.2, 3, -7.8], target: [10.9, 1.1, -13.2] },
  { id: 'cooling', label: 'Cooling tower', eye: [28.6, 6.6, 3.2], target: [20.6, 2.5, -8] },
  { id: 'generator', label: 'Generator', eye: [-19.4, 3.3, 10.8], target: [-22.3, 1.6, 3.4] },
];

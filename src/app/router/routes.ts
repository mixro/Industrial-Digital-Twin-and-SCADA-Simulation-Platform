import { Activity, AlertTriangle, BookOpen, Box, Boxes, Cpu, Droplets, Factory, FlaskConical, Gauge, GraduationCap, LayoutDashboard, LineChart, Network, Settings, Thermometer, Wind, Zap } from 'lucide-react';
import type { DepartmentId } from '@/types/contracts';

export interface NavItem {
  path: string;
  label: string;
  icon: typeof Activity;
  /** Short label for the mobile bottom bar. */
  short?: string;
  department?: DepartmentId;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Side menu groups, in display order. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'plant',
    label: 'Plant',
    items: [
      { path: '/', label: 'Plant Overview', short: 'Overview', icon: LayoutDashboard },
      { path: '/twin', label: 'Digital Twin', short: 'Twin', icon: Network },
      { path: '/plant-3d', label: '3D Plant', short: '3D', icon: Box },
    ],
  },
  {
    id: 'departments',
    label: 'Departments',
    items: [
      { path: '/electrical', label: 'Electrical Power', short: 'Electrical', icon: Zap, department: 'electrical' },
      { path: '/motors', label: 'Motors & Drives', short: 'Motors', icon: Gauge, department: 'motors' },
      { path: '/fluid', label: 'Water & Fluid', short: 'Fluid', icon: Droplets, department: 'fluid' },
      { path: '/production', label: 'Manufacturing', short: 'Production', icon: Factory, department: 'production' },
      { path: '/thermal', label: 'Thermal Process', short: 'Thermal', icon: Thermometer, department: 'thermal' },
      { path: '/utilities', label: 'Utilities', icon: Wind, department: 'utilities' },
      { path: '/instrumentation', label: 'Instrumentation', short: 'Instruments', icon: Cpu, department: 'instrumentation' },
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    items: [
      { path: '/alarms', label: 'Alarms & Events', short: 'Alarms', icon: AlertTriangle },
      { path: '/trends', label: 'Trends & Analytics', short: 'Trends', icon: LineChart },
    ],
  },
  {
    id: 'learn',
    label: 'Learn',
    items: [
      { path: '/learn', label: 'Learn', icon: GraduationCap },
      { path: '/lab', label: 'Simulation Lab', short: 'Sim Lab', icon: FlaskConical },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      { path: '/equipment', label: 'Equipment Registry', short: 'Equipment', icon: Boxes },
      { path: '/settings', label: 'System Settings', short: 'Settings', icon: Settings },
      { path: '/docs', label: 'Documentation', short: 'Docs', icon: BookOpen },
    ],
  },
];

/** Every page in menu order. */
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const DEPT_PATH: Record<DepartmentId, string> = {
  electrical: '/electrical',
  motors: '/motors',
  fluid: '/fluid',
  production: '/production',
  thermal: '/thermal',
  utilities: '/utilities',
  instrumentation: '/instrumentation',
};

export const DEPT_LABEL: Record<DepartmentId, string> = {
  electrical: 'Electrical Power',
  motors: 'Motors & Drives',
  fluid: 'Water & Fluid',
  production: 'Manufacturing',
  thermal: 'Thermal Process',
  utilities: 'Utilities',
  instrumentation: 'Instrumentation',
};

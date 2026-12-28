import { Activity, AlertTriangle, BookOpen, Box, Boxes, Cpu, Droplets, Factory, FlaskConical, Gauge, LayoutDashboard, LineChart, Network, Settings, Thermometer, Wind, Zap } from 'lucide-react';
import type { DepartmentId } from '@/types/contracts';

export interface NavItem {
  path: string;
  label: string;
  icon: typeof Activity;
  /** Short label for the mobile bottom bar. */
  short?: string;
  department?: DepartmentId;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Plant Overview', short: 'Overview', icon: LayoutDashboard },
  { path: '/twin', label: 'Digital Twin', short: 'Twin', icon: Network },
  { path: '/plant-3d', label: '3D Plant', short: '3D', icon: Box },
  { path: '/electrical', label: 'Electrical Power', short: 'Electrical', icon: Zap, department: 'electrical' },
  { path: '/motors', label: 'Motors & Drives', short: 'Motors', icon: Gauge, department: 'motors' },
  { path: '/fluid', label: 'Water & Fluid', short: 'Fluid', icon: Droplets, department: 'fluid' },
  { path: '/production', label: 'Manufacturing', short: 'Production', icon: Factory, department: 'production' },
  { path: '/thermal', label: 'Thermal Process', short: 'Thermal', icon: Thermometer, department: 'thermal' },
  { path: '/utilities', label: 'Utilities', icon: Wind, department: 'utilities' },
  { path: '/instrumentation', label: 'Instrumentation', short: 'Instruments', icon: Cpu, department: 'instrumentation' },
  { path: '/alarms', label: 'Alarms & Events', short: 'Alarms', icon: AlertTriangle },
  { path: '/lab', label: 'Simulation Lab', short: 'Sim Lab', icon: FlaskConical },
  { path: '/trends', label: 'Trends & Analytics', short: 'Trends', icon: LineChart },
  { path: '/equipment', label: 'Equipment Registry', short: 'Equipment', icon: Boxes },
  { path: '/settings', label: 'System Settings', short: 'Settings', icon: Settings },
  { path: '/docs', label: 'Documentation', short: 'Docs', icon: BookOpen },
];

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

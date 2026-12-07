import { Activity, AlertTriangle, BookOpen, Boxes, Cpu, Droplets, Factory, FlaskConical, Gauge, LayoutDashboard, LineChart, Network, Settings, Thermometer, Wind, Zap } from 'lucide-react';
import type { DepartmentId } from '@/types/contracts';

export interface NavItem {
  path: string;
  label: string;
  icon: typeof Activity;
  department?: DepartmentId;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Plant Overview', icon: LayoutDashboard },
  { path: '/twin', label: 'Digital Twin', icon: Network },
  { path: '/electrical', label: 'Electrical Power', icon: Zap, department: 'electrical' },
  { path: '/motors', label: 'Motors & Drives', icon: Gauge, department: 'motors' },
  { path: '/fluid', label: 'Water & Fluid', icon: Droplets, department: 'fluid' },
  { path: '/production', label: 'Manufacturing', icon: Factory, department: 'production' },
  { path: '/thermal', label: 'Thermal Process', icon: Thermometer, department: 'thermal' },
  { path: '/utilities', label: 'Utilities', icon: Wind, department: 'utilities' },
  { path: '/instrumentation', label: 'Instrumentation', icon: Cpu, department: 'instrumentation' },
  { path: '/alarms', label: 'Alarms & Events', icon: AlertTriangle },
  { path: '/lab', label: 'Simulation Lab', icon: FlaskConical },
  { path: '/trends', label: 'Trends & Analytics', icon: LineChart },
  { path: '/equipment', label: 'Equipment Registry', icon: Boxes },
  { path: '/settings', label: 'System Settings', icon: Settings },
  { path: '/docs', label: 'Documentation', icon: BookOpen },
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

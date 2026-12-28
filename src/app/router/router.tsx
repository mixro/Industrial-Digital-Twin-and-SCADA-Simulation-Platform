import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '@/app/layout/AppShell';

const Overview = lazy(() => import('@/features/overview/OverviewPage'));
const Twin = lazy(() => import('@/features/digital-twin/DigitalTwinPage'));
const Plant3D = lazy(() => import('@/features/plant-3d/Plant3DPage'));
const Electrical = lazy(() => import('@/features/electrical/ElectricalPage'));
const Motors = lazy(() => import('@/features/motors-drives/MotorsPage'));
const Fluid = lazy(() => import('@/features/fluid-systems/FluidPage'));
const Production = lazy(() => import('@/features/production/ProductionPage'));
const Thermal = lazy(() => import('@/features/thermal/ThermalPage'));
const Utilities = lazy(() => import('@/features/utilities/UtilitiesPage'));
const Instrumentation = lazy(() => import('@/features/instrumentation/InstrumentationPage'));
const Alarms = lazy(() => import('@/features/alarms-events/AlarmsPage'));
const Lab = lazy(() => import('@/features/simulation-lab/SimulationLabPage'));
const Learn = lazy(() => import('@/features/learn/LearnPage'));
const Lesson = lazy(() => import('@/features/learn/LessonPage'));
const Trends = lazy(() => import('@/features/analytics/TrendsPage'));
const Equipment = lazy(() => import('@/features/equipment-registry/EquipmentPage'));
const Settings = lazy(() => import('@/features/settings/SettingsPage'));
const Docs = lazy(() => import('@/features/documentation/DocumentationPage'));

const page = (el: ReactNode) => <Suspense fallback={<div className="p-6 text-muted">Loading…</div>}>{el}</Suspense>;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: page(<Overview />) },
      { path: 'twin', element: page(<Twin />) },
      { path: 'plant-3d', element: page(<Plant3D />) },
      { path: 'electrical', element: page(<Electrical />) },
      { path: 'motors', element: page(<Motors />) },
      { path: 'fluid', element: page(<Fluid />) },
      { path: 'production', element: page(<Production />) },
      { path: 'thermal', element: page(<Thermal />) },
      { path: 'utilities', element: page(<Utilities />) },
      { path: 'instrumentation', element: page(<Instrumentation />) },
      { path: 'alarms', element: page(<Alarms />) },
      { path: 'learn', element: page(<Learn />) },
      { path: 'learn/:lessonId', element: page(<Lesson />) },
      { path: 'lab', element: page(<Lab />) },
      { path: 'trends', element: page(<Trends />) },
      { path: 'equipment', element: page(<Equipment />) },
      { path: 'settings', element: page(<Settings />) },
      { path: 'docs', element: page(<Docs />) },
      { path: '*', element: <div className="p-6">Page not found.</div> },
    ],
  },
]);

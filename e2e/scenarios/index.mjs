// Concatenates the per-area scenario files in the original run order.
import { authScenarios } from './auth.mjs';
import { dashboardScenarios } from './dashboard.mjs';
import { wizardScenarios } from './wizard.mjs';
import { landingScenarios } from './landing.mjs';
import { formScenarios } from './form.mjs';
import { ticketsScenarios } from './tickets.mjs';
import { publicScenarios } from './public.mjs';
import { manageScenarios } from './manage.mjs';
import { adminScenarios } from './admin.mjs';
import { responsiveScenarios } from './responsive.mjs';

export const scenarios = [...authScenarios, ...dashboardScenarios, ...wizardScenarios, ...landingScenarios, ...formScenarios, ...ticketsScenarios, ...publicScenarios, ...manageScenarios, ...adminScenarios, ...responsiveScenarios];

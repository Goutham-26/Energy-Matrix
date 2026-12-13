import { GRAPHQL_SDL } from '../../../../packages/shared-types/src/index.mjs';

/**
 * Lightweight, zero-dependency GraphQL query & mutation dispatcher tailored for the BFF layer.
 * Supports standard POST /graphql { query, variables, operationName } payloads.
 */
export function createGraphqlExecutor(bffService) {
  const resolvers = {
    dashboard: async (vars) => bffService.getDashboardBundle(vars.buildingId || 'bldg-travancore'),
    telemetryLive: async (vars) => (await bffService.getDashboardBundle(vars.buildingId || 'bldg-travancore')).telemetry,
    peakAlerts: async (vars) => bffService.getPeakAlerts(vars.buildingId || 'bldg-travancore'),
    afterHoursFloors: async (vars) => bffService.getAfterHoursFloors(vars.buildingId || 'bldg-travancore'),
    scheduleAcShutdown: async (vars) =>
      bffService.scheduleAcShutdown(vars.floorId, { scheduledOffTime: vars.offTime, enabled: vars.enabled }),
    setFloorAcStatus: async (vars) => bffService.setFloorAcStatus(vars.floorId, vars.acStatus),
    trimNonEssentialLoads: async (vars) => bffService.trimNonEssentialLoads(vars.buildingId || 'bldg-travancore'),
    acknowledgeAlert: async (vars) => bffService.acknowledgeAlert(vars.alertId),
    triggerPeakSpikeDemo: async (vars) => bffService.triggerPeakSpikeDemo(vars.buildingId || 'bldg-travancore'),
    setSimulatedHour: async (vars) => bffService.setSimulatedHour(vars.hour)
  };

  return {
    sdl: GRAPHQL_SDL,
    async execute({ query = '', variables = {} }) {
      if (!query || typeof query !== 'string') {
        return { errors: [{ message: 'GraphQL query string is required' }] };
      }

      if (query.includes('__schema')) {
        return {
          data: {
            __schema: {
              types: ['DashboardBundle', 'TelemetrySnapshot', 'FloorLoad', 'PeakAlert', 'DailySaving'],
              sdl: GRAPHQL_SDL
            }
          }
        };
      }

      const data = {};
      const errors = [];

      for (const [opName, resolver] of Object.entries(resolvers)) {
        const pattern = new RegExp(`\\b${opName}\\b`);
        if (pattern.test(query)) {
          try {
            data[opName] = await resolver(variables || {});
          } catch (err) {
            errors.push({ message: err?.message || String(err), path: [opName] });
          }
        }
      }

      if (Object.keys(data).length === 0 && errors.length === 0) {
        errors.push({ message: 'No matching GraphQL root field found in query' });
      }

      return errors.length > 0 ? { data, errors } : { data };
    }
  };
}

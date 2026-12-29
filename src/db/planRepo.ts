import type { Plan, PlanDay } from '../types/domain';
import { db, nowIso } from './database';

/**
 * Stores a new plan and trains by it from now on. The plans before stay, except the one a new phone
 * comes with: nobody has chosen or even seen it.
 */
export async function savePlan(plan: Plan, days: PlanDay[]): Promise<void> {
  const ts = nowIso();
  await db.transaction('rw', [db.plans, db.planDays, db.settings], async () => {
    const isNew = (await db.settings.get('default'))?.setupOpen;
    for (const p of await db.plans.toArray()) {
      if (p.id === plan.id || !p.isActive) continue;
      await db.plans.update(p.id, { isActive: false, isDeleted: isNew ? true : p.isDeleted, updatedAt: ts });
      if (isNew) await db.planDays.where('planId').equals(p.id).modify({ isDeleted: true, updatedAt: ts });
    }
    await db.plans.put(plan);
    await db.planDays.bulkPut(days);
    // How many days was answered a moment ago: it is the weekly goal, too
    await db.settings.update('default', {
      activePlanId: plan.id,
      weeklyGymTarget: days.length,
      setupOpen: false,
      updatedAt: ts,
    });
  });
}

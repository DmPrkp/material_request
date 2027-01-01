export const NOTIFICATION_ACTIONS = ['approve', 'reject', 'open', 'dismiss'] as const;
export type NotificationAction = (typeof NOTIFICATION_ACTIONS)[number];

export interface ActionSource {
  url?: string | null;
  actionType?: string | null;
}

export function actionsFor(source: ActionSource): NotificationAction[] {
  const actions: NotificationAction[] = [];
  if (source.actionType === 'company_join_request') {
    actions.push('approve', 'reject');
  }
  if (source.url) actions.push('open');
  actions.push('dismiss');
  return actions;
}

module.exports = {
  documentation: [
    'index',
    'concepts',
    'getting-started',
    { type: 'category', label: 'Биллинг: GVK и OpenMeter', collapsed: false, items: [
      'billing/index', 'billing/architecture', 'billing/configuration',
      'billing/metering-policies', 'billing/tariffs', 'billing/subscriptions', 'billing/openmeter',
      'billing/state-and-reports', 'billing/examples', 'billing/operations',
    ] },
    { type: 'category', label: 'Руководство пользователя', collapsed: false, items: [
      'user-guide/login', 'user-guide/profile', 'user-guide/projects', 'user-guide/quotas',
      'user-guide/s3', 'user-guide/loadbalancer', 'user-guide/postgresql', 'user-guide/mongodb', 'user-guide/rabbitmq', 'user-guide/monitoring', 'user-guide/logging', 'user-guide/audit', 'user-guide/iam', 'user-guide/history', 'user-guide/costs',
    ] },
    { type: 'category', label: 'Руководство администратора', items: [
      'operator-manual/installation', 'operator-manual/monitoring', 'operator-manual/logging', 'operator-manual/audit', 'operator-manual/wazuh', 'operator-manual/dex',
      'operator-manual/projects', 'operator-manual/history', 'operator-manual/quotas', 'operator-manual/rbac',
      'operator-manual/product-packages', 'operator-manual/catalog', 'operator-manual/resource-pages', 'operator-manual/resource-actions', 'operator-manual/iaas', 'operator-manual/vpc', 'operator-manual/loadbalancer',
      'operator-manual/s3', 'operator-manual/postgresql', 'operator-manual/mongodb', 'operator-manual/rabbitmq', 'operator-manual/radosgw-provider', 'operator-manual/ingress-tls', 'operator-manual/billing-installation',
      'operator-manual/billing-configuration', 'operator-manual/upgrading',
      'operator-manual/backup', 'operator-manual/troubleshooting',
    ] },
    { type: 'category', label: 'Справочник', items: [
      'reference/entities', 'reference/roles', 'reference/helm-values',
      'reference/annotations', 'reference/postgresql', 'reference/loadbalancer', 'reference/mongodb', 'reference/rabbitmq', 'reference/monitoring', 'reference/logging', 'reference/audit', 'reference/data-list', 'reference/history', 'reference/quotas', 'reference/resource-map', 'reference/billing-binding', 'reference/cost-report',
    ] },
    'faq',
  ],
};

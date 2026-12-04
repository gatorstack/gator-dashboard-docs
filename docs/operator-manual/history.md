---
title: История действий
---

Gator History хранит операции основных namespaced XR в отдельном ClickHouse.
Kubernetes содержит каталог, XRD, права и текущие ресурсы; HistoryRecord и
HistoryPolicy для новой истории не используются.

## Установка

Нужны Helm, cert-manager, StorageClass, ProductResource/Project каталог и Crossplane
с namespaced XRD. Используйте chart `charts/gator-history` из комплекта Gator History.
Предварительно создайте в namespace gator-history Secret `gator-history-clickhouse`
с ключом password через ваш штатный секретный delivery. Не храните пароль в values.

```yaml
# history-values.yaml
capture:
  catalogNamespace: gator-dashboard
  retentionDays: 30
  controllerSubjects:
  - namespace: crossplane-system
    name: crossplane
  readRules:
  - apiGroups: [orders.example.org]
    resources: [orders]
  result:
    success: [{type: Ready, status: 'True'}, {type: Synced, status: 'True'}]
    failure: [{type: Synced, status: 'False', reasons: [ReconcileError]}]
    observedGenerationCondition: Synced
    timeoutSeconds: 1800
    ignorePaths: [/spec/crossplane]
  relay:
    enabled: false
clickhouse:
  existingSecret: gator-history-clickhouse
  storage: 20Gi
```

```sh
helm upgrade --install gator-history charts/gator-history --kube-context study \
  --namespace gator-history --create-namespace -f history-values.yaml --wait
kubectl --context study -n gator-history rollout status statefulset/gator-history-clickhouse
kubectl --context study -n gator-history rollout status deployment/gator-history
```

Chart создаёт отдельные database/PVC, TLS сертификаты и два capture/query
replicas. Он не использует ClickHouse/PVC биллинга. ClickHouse одноузловой, без HA хранилища.
Result writer выбирается через Lease; replicas обновляются RollingUpdate.
Lease содержит текущее лидерство, не пользовательскую историю.
Пароль и CH user на существующем PVC меняйте согласованно, не простой заменой env.

## Сбор

Настройте native Kubernetes Metadata audit финальных ResponseComplete/Panic на
`https://gator-history.gator-history.svc/audit`. Сервер проверяет TLS client
certificate CN `gator-history-audit`; chart выпускает соответствующий Secret.
Используйте CA сервиса и штатные audit-webhook batching/retry вашего API server.
Не включайте полные request/response bodies и не сужайте общий security audit:
AuditTrail Kubernetes source остаётся независимым.

Пример kubeconfig для native audit sender (служебные файлы находятся только на
control plane, права 0600; адрес Service должен быть достижим с узла API server):

```yaml
apiVersion: v1
kind: Config
clusters:
- name: history
  cluster:
    server: https://SERVICE_CLUSTER_IP/audit
    tls-server-name: gator-history.gator-history.svc
    certificate-authority: /etc/kubernetes/audit/history/ca.crt
users:
- name: api-server
  user:
    client-certificate: /etc/kubernetes/audit/history/tls.crt
    client-key: /etc/kubernetes/audit/history/tls.key
contexts:
- name: history
  context: {cluster: history, user: api-server}
current-context: history
```

Файлы ca.crt/tls.crt/tls.key доставляются из Secret gator-history-audit-client
защищённым средством управления control plane. Передавайте kubeconfig через
native `audit-webhook-config-file`, `audit-webhook-mode=batch`,
`audit-webhook-batch-max-wait=1s`. Политика остаётся Metadata; не заменяйте
существующую security policy и не отключайте audit-log sink. Изменение flags и
перезапуск API server выполняются штатной процедурой вашего Kubernetes.

Validating webhook с sideEffects=None и failurePolicy=Ignore добавляет безопасный
diff. Rules обновляются по served namespaced XRD из ProductResource каталога.
Системные fields, status-only/finalizer-only и dependent resources не сохраняются.
Объявляйте controllerSubjects явно; не исключайте все ServiceAccounts, иначе
потеряются kubectl/CI операции. До готовности CH/config audit endpoint отвечает503.
Если admission не был вызван, Metadata не содержит business diff; такие попытки
ищите в Kubernetes security audit.

Для durable relay включите capture.relay.enabled и задайте auditPath/dataPath
контрольных нод. Он повторяет Metadata с mTLS через bounded disk buffer 256 MiB.
Ротация исходного файла и диск не должны обгонять доставку; отслеживайте native
API audit drops, ошибки/возраст/размер Vector buffer и свободное место нод/PVC.

## Dashboard и доступ

```yaml
history:
  enabled: true
  endpoint: http://gator-history.gator-history.svc:8080
```

Dashboard передаёт caller token. Сервис делает TokenReview и SubjectAccessReview
на list `history.gatorstack.dev/operations` в namespace проекта и читает актуальный
Project UID. Это виртуальное право RBAC без CRD и без хранения истории в API.
Пример проектной роли:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: history-reader, namespace: example-project}
rules:
- apiGroups: [history.gatorstack.dev]
  resources: [operations]
  verbs: [list]
```

Назначьте её штатным RoleBinding. Общие роли Dashboard включают чтение истории
при history.enabled. Публиковать CH наружу нельзя; ingress NetworkPolicy chart
допускает только collector. Query HTTP допускается в доверенной служебной сети,
внешние подключения используйте только через HTTPS. Browser не получает CH пароль.

## Хранение и переход

capture.retentionDays задаёт 1..365 дней, default 30. Query немедленно исключает
старые строки; физическое освобождение ClickHouse происходит асинхронно при TTL
merges. Уменьшение срока действует и на существующую таблицу, увеличение не
восстанавливает удалённые данные. Резервируйте ClickHouse/PVC отдельно.
ReplacingMergeTree читается с FINAL, поэтому replay не создаёт дубли в UI и не
отменяет терминальный статус. См. [ClickHouse ReplacingMergeTree](https://clickhouse.com/docs/engines/table-engines/mergetree-family/replacingmergetree).

Для обновления с 0.3 сначала установите CH/service и проверьте UI/kubectl mutations,
actor/diff/результаты, replay и межпроектный RBAC. Переключите Dashboard endpoint
и AuditTrail historyURL. Убедитесь, что старые writers остановлены. Затем в
согласованное окно отдельно удалите старые HistoryRecord/HistoryPolicy и их CRDs.
Chart сам их не удаляет; старые noisy записи не импортируются. Очистка не затрагивает
Events, Pods, XR, ActionInvocation, Secrets и billing PVC.

Сохраните предыдущие Helm revisions и приватные values/manifest перед переключением.
Rollback возвращает прежние releases; ClickHouse PVC и legacy CRD сохраняются.
После выделения продукта в самостоятельный release выбирайте revision консоли
после detach: откат на старый umbrella с этим продуктом вернёт прежнюю ownership.
Compute обновляется и откатывается только в собственном gator-compute release;
его каталожные UID должны оставаться прежними. Проверяйте отсутствие пересечения
рендера консоли с inventory самостоятельного release перед upgrade и rollback.
Откатывайте совместимый комплект: сначала каталоги к сохранённым revisions, затем
Dashboard, Audit runtime и History. Новый Dashboard принимает прежнее имя renderer;
старому Dashboard нужны прежние каталоги и API. ClickHouse PVC при этом сохраняется.
Study installer по умолчанию использует закреплённые Helm-пакеты, чтобы соседние
незавершённые изменения каталога не попадали в отдельный выкат истории.

Штатная study-проверка `scripts/verify-history-study.py` создаёт отдельный временный
проект и отключённый AuditTrail без внешней доставки. Через отдельный ServiceAccount
она проверяет kubectl create/patch/delete, точного инициатора, diff, подтверждённый
результат, маскирование чувствительного canary, RBAC и настоящий desktop/mobile UI
на главной, в аудите и карточке ресурса. Fixtures удаляются после проверки.
Доказательства сохраняются локально через GATOR_HISTORY_EVIDENCE_DIR, токен не выводится.

`/readyz` проверяет capture config, `/storagez` — CH, `/healthz` — процесс.
При недоступном CH admission продолжает формировать проекцию, а доставка
возвращает503 и повторяется. Контролируйте оба readiness сигнала отдельно. Дополнительно наблюдайте
`gator_history_operations_received_total`, `gator_history_storage_errors_total`
и метрики native sender/Vector. Ошибка сервиса должна оставаться 503, не пустым
журналом. Удаление legacy данных и rollout выполняются отдельной явной операцией.

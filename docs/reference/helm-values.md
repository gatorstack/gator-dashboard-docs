# Параметры Helm

Эта страница описывает настройки установки, которые обычно меняет администратор.
Файл values должен сохранять все настройки вашей среды. Учётные данные
передавайте через Secret, а не в открытом файле.

## Dashboard

| Параметр | Назначение / исходное значение chart |
| --- | --- |
| `image.repository`, `image.tag` | Образ; выбирайте явно образ своей поставки |
| `imagePullSecrets` | Имена Secret доступа к приватному реестру |
| `replicaCount` | 1; сессии находятся в памяти реплики |
| `cookieSecure` | true; для публичной консоли нужен HTTPS |
| `service.port` | 8080 |
| `ingress.enabled` | false |
| `ingress.className`, `host`, `tls`, `annotations` | Контроллер, DNS, сертификаты и настройки прокси |
| `webhook.enabled` | true; TLS admission Project и управляемых зависимостей |
| `webhook.certManager.enabled` | false; включите для автоматического leaf-продления |
| `webhook.tls.existingSecret`, `caBundle` | Внешний сертификат webhook и CA |
| `iam.enabled` | true; User/Group требуют установленного Gator Dex |
| `iam.identityPrefix` | dex:; должен совпадать с kube-apiserver |
| `iam.passwordNamespace` | gator-dex-users |
| `oidc.enabled` | false |
| `oidc.issuer`, `clientID`, `redirectURL` | Параметры OIDC клиента |
| `oidc.existingSecret` | Secret в namespace Dashboard, ключ client-secret |
| `catalog.schemaConfigMapNames` | Разрешённые для чтения schema ConfigMap |
| `rbac.authentificated.enabled` | true; общие базовые права |
| `rbac.authentificated.subjects` | По умолчанию system:authenticated |
| `rbac.roleCatalog.enabled` | true; auditor/viewer/editor/owner |
| `rbac.roleCatalog.bindableRoles` | Имена внешних ClusterRole, которые разрешено bind владельцам проектов |
| `rbac.standardRoles` | Дополнительные ClusterRole; включает legacy projectviewer |
| `rbac.projectBindings` | Назначения проектного доступа через Helm |
| `rbac.clusterRoleBindings` | Явные назначения на уровне кластера |
| `rbac.testAdmin` | false; при true создаёт тестовый SA с cluster-admin |
| `resources` | CPU/memory requests и limits |

Продуктовые catalog/products/pages/resources и роли находятся в отдельных
продуктовых чартах. Helm заменяет их массивы целиком.

## Несколько установок в одном кластере

Общие ClusterRole имеют фиксированные имена. Для второй установки отключите
создание общих объектов:

```yaml
rbac:
  roleCatalog:
    enabled: false
  standardRoles: []
  authentificated:
    enabled: false
```

Общие роли первой установки остаются. Доступ к каталогу второй установки
назначьте отдельным RoleBinding на её `<release>-catalog-reader` в её namespace.
Проверьте права на ConfigMap схем второй установки.

## Gator Dex

| Параметр | Назначение |
| --- | --- |
| `image.repository`, `image.tag` | Совместимый образ Gator Dex |
| `configSecretName` | Secret с ключом config.yaml |
| `configFile` | Конфигурация через --set-file; chart создаёт Secret |
| `envFrom` | Secret с клиентскими и provider credentials |
| `localUsers.enabled` | Создание credentials namespace и прав Dex на get Secret |
| `localUsers.passwordNamespace` | Namespace локальных паролей |
| `rbac.autoCreateUsers` | Создание User при первом внешнем входе |
| `persistence.enabled`, `size`, `storageClass` | PVC SQLite, по умолчанию 1 GiB |
| `ingress.*` | HTTPS публикация issuer |

Содержимое issuer/connectors/clients настраивается в конфигурации Dex, а не
отдельными значениями chart. Пример: [Gator Dex](../operator-manual/dex.md).

## Gator Cost и OpenMeter

| Chart / параметр | Назначение |
| --- | --- |
| Cost: `image.*`, `ui.image` | Образы collector/workers и UI |
| Cost: `postgres.storageClass`, `storageSize` | PVC ledger PostgreSQL |
| Cost: `sourcePermissions` | Read-only доступ к выбранным GVR |
| Cost: `collector.replicas` | Один collector |
| Cost: `workers.replicas` | Независимое число minute workers |
| OpenMeter: `storageClass` | Класс PVC Kafka, ClickHouse и Redis |
| OpenMeter: `openmeter.configSecret` | Secret полной конфигурации upstream |
| OpenMeter: `openmeter.apiImage`, `image` | Совместимые API и workers из поставки |

Тарифы и выбор ресурсов задаются через CRD, а не через значения chart:
[настройка учёта](../operator-manual/billing-configuration.md).

## Прогноз заказа

| Chart / поле | Назначение |
| --- | --- |
| Dashboard `billing.enabled` | Подключить серверный адаптер прогноза |
| Dashboard `billing.adapterName`, `adapterURL` | Имя подключения и доверенный внутренний HTTP(S) URL |
| Dashboard `billing.existingSecret` | Secret в namespace Dashboard, ключ token |
| Cost `estimate.enabled`, `estimate.existingSecret` | Включить отдельную авторизацию /v2/estimate; Secret с ключом token |
| Продукты `billing.enabled` | Установить BillingBinding, MeteringPolicy и привязки ресурсов |
| Продукты `billing.projectNamespaces` | Явный список namespace источников для установленных правил |
| OpenMeter `clickhouse.resources`, `clickhouse.maxServerMemoryUsage` | Лимиты Pod и внутренний бюджет ClickHouse; настройте под объём истории |

Бизнес-правила описывает [BillingBinding](billing-binding.md). Secret адаптера
отдельный от административного bearer Cost; он не открывает административный API.

## История действий

`history.enabled` включает producer Dashboard (по умолчанию false).
`history.policyRef` выбирает HistoryPolicy (по умолчанию dashboard).
Оператор и его chart устанавливаются отдельно; параметры описаны в
[руководстве Gator History](../operator-manual/history.md).

## Списки данных

`dataLists.adapters` задаёт installation-managed адаптеры: `name`, внутренний
HTTP(S) `url`, `existingSecret` (ключ `token` в namespace Dashboard). Credentials
монтируются read-only; caller token адаптеру не пересылается. URL не может
содержать username/password, query или fragment; redirects запрещены.
См. [контракт data-list](data-list.md) и [мониторинг](../operator-manual/monitoring.md).

## Мониторинг ядра

`monitoring.enabled` включает Product, API и контроллер; `credentialNamespace`
задаёт защищённое хранилище credentials, `backend` — MonitoringBackend spec.
`sourcePermissions` расширяет RBAC контроллера на объявленные исходные GVK.
Сетевые и export policy задаются в backend. Контроллер и Dashboard используют
один образ; `image.digest` позволяет закрепить его digest.

[Установка](../operator-manual/monitoring.md), [GVK](monitoring.md).

## Логирование

```yaml
logging:
  backends:
  - name: native
    url: http://vmauth-logs.logging.svc:8427
    existingSecret: gator-logging-reader
```

Secret находится в namespace Dashboard и содержит `token`. URL и credentials
не переопределяются ProductResource или запросом клиента. По умолчанию список
пустой. [Полная настройка](../operator-manual/logging.md).

| Параметр | Назначение |
| --- | --- |
| `managedResources.enabled` | true; требует webhook.enabled, включает opt-in защиту зависимостей |
| `managedResources.controllerUsers` | Точные usernames writers, по умолчанию Crossplane core SA |
| `managedResources.statusUsers` | Точные usernames writers только status/finalizers |
| `managedResources.cleanupUsers` | Точные usernames cleanup/DELETE; штатный garbage collector |
| `managedResources.adminGroups` | Административное исключение; по умолчанию system:masters |

## Agent Gateway в региональном чарте

| Параметр | Назначение |
| --- | --- |
| `gateway.enabled` | Включить отдельный шлюз для ВМ, по умолчанию false |
| `gateway.host` | Единое DNS-имя для WSS, HTTPS, OIDC Client Credentials и аудитории JWT |
| `gateway.replicas` | От 1 до 32 реплик с отдельными ключами, по умолчанию 3 |
| `gateway.image`, `gateway.haproxyImage` | Образы шлюза и HAProxy. По умолчанию шлюз загружается из публичного репозитория docker.io/valerahex/gator-agent-gateway |
| `gateway.imagePullSecret` | Имя Secret для доступа к закрытому реестру в namespace gator-gateway. Для публичного образа оставьте пустым |
| `gateway.ingressNamespace` | Namespace контроллера F5 NGINX |
| `gateway.clientNamespaces` | Разрешённые внутренние потребители SSH, метрик и состояния |
| `gateway.logs.enabled` | Включить отдельный поток Vector в OpenObserve, по умолчанию false |
| `gateway.logs.host`, `port`, `organization`, `stream` | Адрес HTTPS, порт, организация и поток назначения |

Для `gateway.logs.enabled=true` в Secret gateway-logs нужны поля stcp,
ingest, basic и отдельный секрет oidc для локального клиента журналов.
Секрет каждого клиента ВМ создаётся при первой загрузке внутри ВМ.

Подготовка ключей, выдача приглашений и проверка маршрутов описаны в
[руководстве по доступу к ВМ](../operator-manual/agent-gateway.md).

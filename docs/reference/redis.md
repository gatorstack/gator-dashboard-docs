# RedisCluster

`redis.gatorstack.dev/v1alpha1` → `RedisCluster`. Один namespaced XR на заказ.
Новые заказы используют Composition `gator-redis` для запуска VM OpenStack.

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node`, `sentinel` или `redis-cluster` |
| `region`, `networkRef` | Регион OpenStack и ссылка на NetworkV2 текущего проекта |
| `flavorRef` | Ссылка на опубликованный FlavorV2 разрешённого региона |
| `storageType`, `storageGiB` | Тип Cinder и размер диска на каждую VM |
| `hosts[]` | Зона, ссылка на подсеть, внешний доступ, шард Cluster или приоритет Sentinel |
| `securityGroups[]`, `allowedCIDRs[]` | Группы безопасности и клиентские IPv4-сети |
| `tls`, `useFQDN`, `sentinelAuth` | TLS, рекламируемые имена и аутентификация Sentinel |
| `persistent`, `version` | Персистентность и линия Redis 7.2 или 8.2 |
| `evictionPolicy`, `maxMemoryPercent`, `clientTimeout`, `databases` | Настройки Redis; Redis Cluster использует БД 0 |
| `slowlogThresholdMicros`, `slowlogMaxLength`, `keyspaceNotifications` | Диагностика и уведомления Redis |
| `backupEnabled`, `backupTimeUTC`, `backupRetentionDays` | Ежедневные RDB на Cinder-диске первой VM |
| `environment`, `description`, `tags` | Метаданные заказа |
| `deletionProtection` | Защищает от DELETE, по умолчанию включено |

Ссылки на инфраструктуру содержат `name` и `uid`. В `status.hosts` доступны
адрес, зона и номер шарда каждого хоста. `status.connectionSecretRef.name`
указывает на Secret подключения. Условия XR показывают согласование
инфраструктурных ресурсов и проверку доступности Redis.

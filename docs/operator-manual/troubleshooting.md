# Устранение неполадок

Начните с целевого кластера и состояния компонентов:

```sh
oc --context "$GATOR_CONTEXT" whoami --show-server
oc --context "$GATOR_CONTEXT" -n gator-dashboard get pods,events
oc --context "$GATOR_CONTEXT" -n gator-dex get pods,events
```

## Пользователь вошёл, но проектов нет

Проверьте наличие `Project/project` в namespace и RoleBinding пользователя
или его группы. Базовый `authentificated` даёт обнаружение namespace и каталог,
но не чтение Project. Учётная запись и Group сами не назначают роли.

```sh
oc --context "$GATOR_CONTEXT" -n team-a get projects.dashboard.gatorstack.dev project
oc --context "$GATOR_CONTEXT" -n team-a get rolebindings
```

Сравните subject с реальной identity: обычно `dex:alice` или `dex:developers`.
Если изменилось членство группы, дождитесь обновления токена или войдите заново.

## Вход по паролю не работает

Проверьте, что User существует, не disabled и ссылается на ожидаемый Secret.
Проверьте совпадение credentials namespace в Dex и Dashboard. Нужен bcrypt,
plaintext в htpasswd не принимается. Проверяйте наличие ключа и права Dex,
не выводя содержимое Secret.

```sh
oc --context "$GATOR_CONTEXT" get users.user.gatorstack.dev alice
oc --context "$GATOR_CONTEXT" -n gator-dex-users get secret alice-htpasswd
oc --context "$GATOR_CONTEXT" -n gator-dex logs deployment/gator-dex --tail=100
```

## Провайдер принимает вход, а консоль отказывает

Сверьте issuer, audience/clientID, client secret и точный redirectURL.
Kube-apiserver должен доверять Dex и быть способен загрузить discovery/JWKS.
Проверьте DNS/TLS с его стороны. Сертификат, которому доверяет браузер,
не обязательно уже входит в доверие API server.

## После входа снова появляется страница входа

Проверьте HTTPS и `cookieSecure`. Secure-cookie не отправляется по HTTP.
Также сессию завершает перезапуск Dashboard. Несколько реплик без общего
хранилища/привязки сессий могут приводить к потере сессии между запросами.
Текущая рекомендуемая конфигурация использует одну реплику.

## Не открывается список ролей

Нужно отдельное право list/watch ClusterRole. Роль owner проекта не включает
его автоматически. Можно указать техническое имя роли вручную; возможность bind
всё равно проверит Kubernetes. Не расширяйте права backend ради обхода отказа.

## Не видна страница или ошибка схемы

Проверьте namespace каталога, ProductPage.productRef, единственный источник
schema, наличие нужного ключа ConfigMap и право get на этот ConfigMap.
После изменения каталога/схемы перезагрузите страницу браузера.

403 означает отказ доступа, 404 — отсутствующий объект/страницу/источник,
409 при сохранении IAM — конфликт изменения: откройте свежую карточку и повторите.
422 — неверные поля объекта. Пустая таблица без ошибки означает отсутствие
объектов в доступном списке.

## Объекты не обновляются или карточка не открывается

Проверьте list/watch ресурса, get/watch для карточки и поддержку WatchList
API server. Проверьте буферизацию и timeout прокси. Схемы не обновляются
тем же потоком, что объекты: изменение схемы требует перезагрузки.

Во время обновления Dashboard поток watch может оборваться с 502/503 или
сетевой ошибкой; открытая страница подключается повторно. Если серверная
сессия завершилась после перезапуска, войдите заново. Повторяющиеся ошибки
в стабильном окружении требуют проверки готовности Pod, ingress и Kubernetes API.

Если давно открытая вкладка запрашивает JS/CSS предыдущей сборки и получает
404, консоль один раз автоматически перезагрузит текущий адрес. Повторный
сбой той же сборки не вызывает бесконечных обновлений. При сохранении проблемы
проверьте доступность файлов assets и кэш промежуточного прокси: HTML должен
проходить повторную проверку (`Cache-Control: no-cache`), файлы с хешами могут
кэшироваться длительно (`immutable`). Недоступное sessionStorage отключает
автоматическую повторную загрузку; страницу можно обновить вручную.

## Webhook блокирует создание Project

Если имя отличается от `project`, отказ ожидаем. Для корректного имени
проверьте Ready Dashboard, Service webhook, срок сертификата и доверие caBundle.
Восстановите webhook и сертификаты; не отключайте проверку уникальности как
обычный способ устранения проблемы.

## Нет расходов или данные Estimated

Проверьте состояние [правила учёта и тарифа](billing-configuration.md),
источник, CEL-условие, поля, статус доставки OpenMeter и заполнение PVC.
Estimated означает пропуск наблюдений, а не подтверждённое нулевое потребление.

Для подробного анализа используйте логи компонентов, имеющийся мониторинг
и OpenObserve. Перед передачей диагностических материалов удалите credentials,
токены, DSN и тела Secret.

## Все сервисы недоступны, но Kubernetes API отвечает

Проверьте `DiskPressure` и причины ожидания или выселения Pod:

```sh
oc --context "$GATOR_CONTEXT" get nodes
oc --context "$GATOR_CONTEXT" describe node "$NODE"
oc --context "$GATOR_CONTEXT" -n ingress-nginx get pods
oc --context "$GATOR_CONTEXT" -n gator-dashboard get pods
oc --context "$GATOR_CONTEXT" -n ingress-nginx describe pod "$INGRESS_POD"
```

`Ready=True` у узла может сочетаться с `DiskPressure=True`. Тогда существующие
Pod выселяются из-за нехватки `ephemeral-storage`, а новые не назначаются из-за
taint. При остановке ingress одновременно становятся недоступны сервисы за ним.
Статус PVC `Bound` подтверждает привязку томов, но не состояние приложений или данных.

Если K3s использует SQLite/Kine, отдельно измерьте `server/db/state.db` и WAL.
Размер файла не равен объёму действующих объектов. Проверяйте `PRAGMA page_size`,
`page_count` и `freelist_count` через read-only соединение: живые страницы занимают
`(page_count - freelist_count) * page_size`, остальные страницы переиспользуются
SQLite, но без vacuum могут продолжать занимать filesystem. Legacy HistoryRecord старых установок мог входить
в эту базу; его удаление через API не гарантирует уменьшения файла. Новая история
XR хранится отдельно в ClickHouse.

Уплотнение выполняйте в согласованное окно с остановленным K3s. Сохраните
проверенную логическую копию базы и server token на другом filesystem с доступом
только root. База содержит Secrets. `VACUUM INTO` позволяет создать компактную
копию без изменения логических данных; до замены проверьте целостность, все строки,
BLOB, revisions и sequence IDs. Заменяйте файл только при закрытых соединениях
и после checkpoint WAL. Не удаляйте строки напрямую из Kine.
SQLite `auto_vacuum=FULL` возвращает свободные страницы при commit; для уже
созданной базы включение требует перестроения. Режим добавляет работу при записи
и не ограничивает живые данные, WAL или журналы приложений.
См. [K3s backup/restore](https://docs.k3s.io/datastore/backup-restore),
[SQLite VACUUM](https://www.sqlite.org/lang_vacuum.html) и
[auto_vacuum](https://www.sqlite.org/pragma.html#pragma_auto_vacuum).

Удаление legacy history CRDs и Kubernetes Events — разные операции,
выполняемые только по явному запросу через Kubernetes API. Завершённые
Pod можно удалять отдельно от работающих; ActionInvocation, XR, Secrets и PVC
в такую очистку не входят. После уплотнения проверьте фактический размер файла,
а после запуска — автоматическое снятие DiskPressure и готовность приложений.

Проверьте и каталоги Wazuh на data filesystem: manager alerts и alert indices
могут превысить запросы local-path PVC. Настройки срока и объёма описаны в
[руководстве Wazuh](wazuh.md#хранение-и-ограничение-объёма). Для очистки indexer
используйте API/ISM, сохраняя security index и настройки консоли.

На Ubuntu-узле отдельно проверьте системный filesystem, filesystem контейнеров
и томов, `/var/log/syslog*` и `journalctl --disk-usage`. Сжатие большого журнала
тоже требует места: сначала сохраните неизменяемый архив на другом filesystem,
проверьте его и только затем освобождайте исходный файл.

Для rsyslog задайте `size 100M`, `rotate 7`, `compress`, `nodelaycompress` и
штатный postrotate с переоткрытием файлов rsyslog. Запускайте проверку logrotate
каждую минуту. Файл может превысить порог между проверками; недельная ротация
без ограничения размера не защищает от потока повторяющихся ошибок.
Семантика настроек описана в [руководстве logrotate](https://github.com/logrotate/logrotate/blob/main/logrotate.8.in).

Для journald используйте отдельный drop-in с `SystemMaxUse=1G`,
`SystemMaxFileSize=128M`, `SystemKeepFree=5G`, `RuntimeMaxUse=128M`.
После применения конфигурации выполните ротацию и vacuum архивных journal-файлов;
активные файлы могут добавлять небольшой объём сверх бюджета.
См. [ограничения journald](https://www.freedesktop.org/software/systemd/man/255/journald.conf.html).

После освобождения места kubelet должен сам снять `DiskPressure` и taint.
Дождитесь запуска компонентов и проверьте HTTPS, вход и сервисы с постоянными томами.
Если Deployment имеет desired replicas, но после массового сбоя не создаёт Pods,
проверьте admission endpoints и ReplicaSet events. После восстановления webhook
повторите rollout только затронутого Deployment, сохраняя образы, replicas и PVC.
Для входа сначала восстановите ingress и Dex discovery, затем Dashboard: ошибка
`OIDC discovery failed` при старте консоли может быть следствием недоступного Dex.
Не отключайте OIDC для обхода этой зависимости.
Одновременно устраните источник потока сообщений: например, повторные OOM
оператора истории и ошибки обращений API server к его недоступному webhook.
Ротация ограничивает журналы, но не исправляет такой отказ.

## Kafka Entity Operator перезапускается при запуске

Сравните startup/liveness events, логи и фактическое CPU time JVM. Если health
listener ещё не открылся, а JVM не получает времени CPU, задайте requests для
Topic/User Operator и ограничьте память JVM через container memory limit.
В профиле logging это `kafka.entityOperator.topicOperator.resources` и
`kafka.entityOperator.userOperator.resources`. Например, study резервирует
`100m` CPU и `128Mi` RAM каждому, с memory limit `512Mi`; User Operator получает
`livenessProbe.initialDelaySeconds: 120`. Readiness продолжает проверять реальное
состояние. Изменение Entity Operator не требует смены broker version или PVC.
Проверьте observedGeneration Kafka и готовность обоих контейнеров; один лишь
запущенный процесс Strimzi не доказывает, что профиль уже применён.

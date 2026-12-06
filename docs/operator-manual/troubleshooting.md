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

## Контроллер Managed MySQL в состоянии `ImagePullBackOff`

Проверьте Helm-релиз `gator-mysql` и Deployment `mysql-controller`. В установке
с релизом в `gator-dashboard` контроллер работает в `gator-mysql-system`.

```sh
helm --kube-context "$GATOR_CONTEXT" -n gator-dashboard status gator-mysql
oc --context "$GATOR_CONTEXT" -n gator-mysql-system get deployment mysql-controller
oc --context "$GATOR_CONTEXT" -n gator-mysql-system get pods -l app=mysql-controller -o wide
oc --context "$GATOR_CONTEXT" -n gator-mysql-system describe pods -l app=mysql-controller
```

Проверьте причину в событиях Pod. Ошибка `lookup` указывает на DNS узла, на котором
работает kubelet. При `unauthorized` проверьте право чтения пакета. Для закрытого
registry проверьте ссылку `imagePullSecrets` у Pod или его ServiceAccount. Secret
должен находиться в namespace контроллера. При `manifest unknown` сверьте наличие
digest в registry, а при ошибке выбора платформы — архитектуру узла и образа.
Локальный образ из кэша узла может скрыть ошибку до пересоздания Pod.

Для восстановления используйте образ из проверенного коммита исходного контроллера.
Убедитесь, что реестр доступен узлам и опубликованный digest содержит образ для
их платформы, например `linux/amd64`. Закрепите полный `registry/repository@sha256:…`
в values того же релиза через GitOps. Сравните рендер Helm с текущим манифестом
и проверьте, что обновление затрагивает только шаблон Pod контроллера. Сохраните
существующие заказы, данные и привязки к облачным ресурсам.

После синхронизации дождитесь готовности Deployment и сопоставьте digest
фактически запущенного образа с опубликованным релизом. Для OCI-индекса kubelet
выбирает манифест платформы, поэтому сверьте и его digest. Проверьте согласование
тестового заказа с подготовленными сетью и OpenStack ProviderConfig и выполните
SQL-проверку. У существующего `MySQLCluster` условие `Ready` может сохраняться
со времени предыдущего успешного согласования.

## Все сервисы недоступны, но Kubernetes API отвечает

Проверьте `DiskPressure` и причины ожидания или выселения Pod:

```sh
oc --context "$GATOR_CONTEXT" get nodes
oc --context "$GATOR_CONTEXT" describe node "$NODE"
oc --context "$GATOR_CONTEXT" get pods -A
oc --context "$GATOR_CONTEXT" -n ingress-nginx describe pod "$INGRESS_POD"
```

`Ready=True` у узла может сочетаться с `DiskPressure=True`. Тогда существующие
Pod выселяются из-за нехватки `ephemeral-storage`, а новые не назначаются из-за
taint. При остановке ingress одновременно становятся недоступны сервисы за ним.
Статус PVC `Bound` подтверждает привязку томов, но не состояние приложений или данных.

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
Одновременно устраните источник потока сообщений: например, повторные OOM
оператора истории и ошибки обращений API server к его недоступному webhook.
Ротация ограничивает журналы, но не исправляет такой отказ.

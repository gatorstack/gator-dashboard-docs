# Провайдерские профили проекта

Профиль определяет, какие подключения и квоты получит новый проект. В одном
профиле можно выбрать регионы OpenStack, Ceph S3 и шаблоны Gator Quotas.
Отдельные профили могут подключать только S3 или только Gator Quotas. Квоты
Nova, Cinder и Neutron включаются отдельно для выбранных регионов OpenStack.

## Установка

1. Установите Dashboard с API `dashboard.gatorstack.dev/v1alpha1 ProjectProvisioning`
   и политикой выбора профиля. Подготовьте пустой namespace для команды,
   пометьте его `dashboard.gatorstack.dev/project-provisioning: "true"` и выдайте
   проектную роль, нужную для создания проекта.
2. Установите OpenStack-интеграцию Compute с `iaas.dynamicProjects: true`, если
   профили подключают OpenStack. Сохраните действующие исходные подключения и
   выдайте пользователям чтение общего каталога Compute через
   `iaas.catalogReaderSubjects`. Формы читают из него образы, типы дисков, зоны,
   flavors и внешние сети, а проектные подсети и SSH-ключи читают из проекта.
3. Подготовьте Crossplane 2.4+, OpenStack provider 0.10.0, действующий
   RadosGW provider с API Account и AccessKey для S3, Kubernetes provider
   1.4.1 с server-side apply, функции go-templating 0.13.2 и auto-ready 0.7.3.
   Если используются проектные квоты, установите Gator Quotas и заведите
   `ClusterQuotaTemplate` с правилами нужных GVK.
4. Создайте служебный namespace для chart и разместите в нём региональные
   OpenStack Secrets. Каждый Secret содержит ключ `config` с JSON-конфигурацией
   отдельной служебной идентичности. Ей нужны права Keystone на tenant, пользователя
   и назначение роли, а при включённых региональных квотах — права на изменение
   квот Nova, Cinder и Neutron. Узнайте ID роли `member` в каждом регионе. Для S3
   укажите ссылку на существующий служебный Secret с ключом `credentials`.
   Доступ к служебным namespace и изменение Composition выдавайте только операторам
   платформы. Для production используйте HTTPS для OpenStack и Ceph RGW.
5. Установите release чарта `gator-project-providers` из комплекта Gator Products.
   Дождитесь XRD `ProjectCloudBootstrap` и его CRD. Добавьте имена пользовательских
   Composition в allowlist Dashboard и выдайте разрешённым пользователям `get`
   именно на эти имена. Затем выберите профиль при создании проекта в консоли.

Пример values для OpenStack и S3. ID роли в примере условный.

```yaml
systemNamespace: gator-project-providers
openstack:
  compute:
    catalogNamespace: gator-iaas-catalog
    volumeObserver: true
    console: true
  regions:
    region-a:
      authURL: https://keystone.example.org/v3
      domainID: default
      memberRoleID: "00000000000000000000000000000001"
      memberImpliedRoles: [reader]
      serviceSecret: openstack-bootstrap-region-a
      quotas:
        nova: {cores: 10, instances: 5, ram: 32768}
        cinder: {gigabytes: 100, volumes: 10, snapshots: 10}
        neutron: {network: 5, subnet: 15, router: 5, port: 50}
s3:
  systemNamespace: gator-s3-system
  serviceSecret: provider-admin
  endpoint: https://s3.example.org
  region: us-east-1
profiles:
  compute-region-a-v1:
    openstackRegions: [region-a]
    openstackQuotas: true
    quotaTemplates: [compute]
  object-storage-v1:
    s3: true
  quota-only-v1:
    quotaTemplates: [compute]
```

В каждом регионе проверьте, какие роли наследует `member` в Keystone. Если в них входит `reader`, укажите `memberImpliedRoles: [reader]`, как в примере. При отсутствии унаследованных ролей поле можно опустить. Keystone возвращает полный набор ролей для созданного application credential. При расхождении провайдер сообщит об ошибке изменения неизменяемого поля `roles`.

Укажите `crossplane.serviceAccount`, имена функций и
`kubernetes.providerServiceAccount` / `kubernetes.providerNamespace`, если они
отличаются от значений чарта. Параметр `operatorGroups` перечисляет платформенные
группы, которым разрешено управлять защищённым bootstrap и метками подключений.

```sh
helm upgrade --install gator-project-providers ./gator-project-providers-0.1.0.tgz \
  --kube-context "$GATOR_CONTEXT" --namespace gator-project-providers \
  -f project-providers-values.yaml
oc --context "$GATOR_CONTEXT" wait --for=condition=Established --timeout=120s \
  crd/projectcloudbootstraps.bootstrap.gatorstack.dev
```

## Готовность и диагностика

Crossplane проверяет UID namespace и канонического `Project/project`. Для
каждого выбранного региона он создаёт отдельный Keystone tenant и служебного
пользователя с ролью `member`. Namespaced ProviderConfig получает ограниченный
application credential этого tenant. OpenStack-адаптеры обнаруживают подготовленный
namespace по метке. Статический список регионов формы Compute отражает настройки
инсталляции. Выбирайте регионы из профиля команды. Admission отклоняет операции
вне установленного для команды набора.

Проект с S3 получает классы HOT/COLD и список доступов от собственного Ceph
аккаунта. Служебные ключи RGW хранятся в служебном namespace. Gator Quotas
создаёт учёт использования по правилам локальных Quota. Изменения
`ClusterQuotaTemplate` действуют на последующие проекты. Текущие лимиты
администратор меняет через Quota проекта.

```sh
oc --context "$GATOR_CONTEXT" -n team-a get projectprovisioning project
oc --context "$GATOR_CONTEXT" get projectcloudbootstraps
oc --context "$GATOR_CONTEXT" -n team-a get providerconfigs.openstack.m.crossplane.io
oc --context "$GATOR_CONTEXT" -n team-a get quotas.quotas.gatorstack.dev
oc --context "$GATOR_CONTEXT" -n team-a get configmap -l s3.gatorstack.dev/catalog
```

Дождитесь `Ready=True` и `Synced=True` у `ProjectProvisioning/project`.
При ошибке откройте состояние `ProjectCloudBootstrap`, затем условия его
дочернего ресурса. Проверяйте output Secrets по имени и UID. Ошибка
`AdoptionRequired` означает, что имя подключения или квоты уже занято.

## Перенос существующего подключения

Профиль устанавливается рядом с действующими проектами. Их текущие
ProviderConfig, квоты, адаптеры и заказы остаются у прежних владельцев.

1. До изменений снимите инвентаризацию namespace, Project, заказов,
   ProviderConfig, Secret, RoleBinding и квот с Kubernetes UID и действующими
   owner references. Для каждого региона запишите Keystone tenant, user, app
   credential и внешние UUID заказов. Для S3 запишите ID аккаунта, tenant,
   placements, действующие ProviderConfig и UID Secrets. Снимки держите
   вне Git.
2. Согласуйте отдельный профиль переноса. При первом запуске составьте список
   уже существующих связей по UID и используйте для внешних ресурсов
   `managementPolicies: [Observe]` с подтверждённым external-name. Для
   подключения, квот и каталога сохраняйте их текущие имена, владельцев и
   содержимое Secret. При совпадении имени сверяйте и регион, и внешний
   Keystone UUID. Для S3 сверяйте и tenant, и RGW account ID. Перевыпуск ключей
   не входит в перенос.
3. Сверьте успешный Observe с инвентаризацией, действующим доступом и
   фактическими заказами. Прежде чем передавать владение, проверьте Helm и
   GitOps inventory, исключите одновременную запись старым и новым
   reconciler, подтвердите план возврата прежнему владельцу. Для
   импортированных внешних ресурсов сохраняйте наблюдение до отдельного
   разрешения на изменение.
4. После согласованного переключения повторите сверку UID и external identity,
   включая все активные заказы и вход с действующими credentials. Откат
   ограничьте сменой writer и ownership по сохранённой инвентаризации.

Удаление пользовательского запроса оставляет защищённый bootstrap. Удаление
tenant или ключей и очистку namespace выполняют по отдельной процедуре после
проверки живых заказов. Для новой конфигурации публикуйте новый профиль с новым
именем. Ревизия защищённого bootstrap закреплена в ручном режиме.

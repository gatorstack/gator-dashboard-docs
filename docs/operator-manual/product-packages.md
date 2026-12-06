# Поставка продуктов

Консоль и продукты устанавливаются независимо. Единственный встроенный
специализированный продукт — IAM; его можно отключить. Новый облачный сервис
не требует добавления компонентов или проверок GVK в исходный код консоли.

## Репозитории компонентов

| Репозиторий gatorstack | Назначение |
| --- | --- |
| gator-dashboard | Консоль, generic API/CRD, IAM, chart установки |
| gator-products | Общая библиотека и пакеты остальных продуктов |
| gator-compute | Самостоятельный Compute chart и OpenStack integration |
| gator-mysql | Самостоятельный Helm-чарт каталога Managed MySQL |
| gator-dex | Dex с Kubernetes User/Group и локальной аутентификацией |
| gator-openstack-storage | Самостоятельный Cinder snapshot mini-оператор |
| gator-cost | Адаптер учёта CR и конфигурация биллинга |
| gator-openmeter | Зафиксированный форк OpenMeter с исправлением invoice simulation |
| gator-infrastructure | Terraform и сборка учебной инфраструктуры |

Документация публична; для получения исходников остальных компонентов нужен
доступ к соответствующим приватным репозиториям организации.

## Установить пакет

Сначала установите [консоль](installation.md) и API выбранного провайдера.
Compute устанавливается из самостоятельного приватного репозитория
[gatorstack/gator-compute](https://github.com/gatorstack/gator-compute).
Он включает вычисления, хранение и весь бывший VPC. Общая библиотека и пакеты
продуктов находятся в gator-products. Подробные prerequisites и values — в
[установке Compute](iaas.md#самостоятельная-установка-compute).

```sh
helm dependency build --skip-refresh charts/gator-compute
helm package charts/gator-compute
helm upgrade --install gator-compute ./gator-compute-0.5.0.tgz \
  --kube-context "$GATOR_CONTEXT" --namespace gator-dashboard \
  -f compute-values.yaml --wait
```

Chart содержит vendored generic библиотеку и устанавливается без соседних
checkout. OpenStack integration — charts/gator-openstack в том же комплекте;
providers и оператор снимков устанавливаются отдельно. При переносе из старого
umbrella сначала выполните [передачу ownership](upgrading.md#выделение-compute-в-отдельный-release).

## Установить каталог Managed MySQL

Чарт `gator-mysql-catalog` публикует меню DBaaS, формы и карточки для
namespaced API `mysql.gatorstack.dev/v1alpha1`. Он устанавливается в namespace
каталога Dashboard. Перед установкой подготовьте API и рабочий backend Managed
MySQL, VPC и Compute, а также интеграции биллинга, мониторинга и логов. Форма
заказа получает сети, подсети и флейворы из native GVK этих продуктов.
[Репозиторий gator-mysql](https://github.com/gatorstack/gator-mysql)

В `mysql-catalog-values.yaml` укажите зоны и ID опубликованных флейворов из
того же регионального профиля, который использует backend.

```yaml
flavorCatalogNamespace: gator-iaas-catalog
defaultRegion: region-a
regions:
  region-a:
    zones: [zone-a1, zone-a2, zone-a3]
    flavors:
      small: example-small-flavor-id
      medium: example-medium-flavor-id
```

Из полученного комплекта чартов установите каталог и откройте **DBaaS → Managed MySQL**.

```sh
helm upgrade --install gator-mysql-catalog charts/gator-mysql-catalog \
  --kube-context "$GATOR_CONTEXT" --namespace "$CATALOG_NAMESPACE" \
  -f mysql-catalog-values.yaml --wait
```

### Обновить каталог в полном релизе MySQL

Если текущий релиз Helm владеет каталогом, XRD и runtime, обновляйте каталог
через этот же релиз. Подготовьте полный чарт его установленной версии.
Команда комплекта `gator-mysql` сохраняет дополнительные привязки старой
установки и региональные ограничения флейворов. Для генерации требуется
Python 3 с PyYAML.

```sh
umask 077
workdir=$(mktemp -d)
helm get values "$MYSQL_RELEASE" --kube-context "$GATOR_CONTEXT" \
  -n "$CATALOG_NAMESPACE" --all -o json | \
  python3 scripts/legacy-catalog-values.py > "$workdir/catalog-overlay.json"
helm upgrade "$MYSQL_RELEASE" "$MYSQL_FULL_CHART" --kube-context "$GATOR_CONTEXT" \
  -n "$CATALOG_NAMESPACE" --reuse-values -f "$workdir/catalog-overlay.json" \
  --dry-run=server --hide-secret
```

Сверьте набор объектов с установленным манифестом Helm и проверьте, что diff
затрагивает только ожидаемые определения каталога. Затем повторите обновление
без `--dry-run=server --hide-secret` и проверьте UID заказов, Composition
и дочерних ресурсов. Для выделения каталога в отдельный релиз потребуется
отдельная передача владения.

## Настроить главную

Главной может стать любой продукт, независимо от его имени:

```yaml
apiVersion: dashboard.gatorstack.dev/v1alpha1
kind: Product
metadata:
  name: customer-portal
  namespace: gator-dashboard
spec:
  name: Портал компании
  category: platform
  navigation:
    projectHome: true
    defaultPageRef: {name: customer-overview}
    overview: false
  menu:
    - {name: customer-overview, title: Обзор}
---
apiVersion: dashboard.gatorstack.dev/v1alpha1
kind: ProductPage
metadata:
  name: customer-overview
  namespace: gator-dashboard
spec:
  productRef: {name: customer-portal}
  title: Обзор
  schema:
    inline:
      type: object
      x-dashboard-view: project-overview
```

Назначайте `projectHome` только одному продукту. Конфликт показывается как
ошибка конфигурации. Без назначенной главной открывается общий обзор проекта.
`overview: false` скрывает автоматически добавляемую страницу обзора продукта;
страницы из menu продолжают работать. Старые прямые ссылки на Product/Page
сохраняются.

## Создать собственный продукт

Добавьте `products/<service>/chart`. Chart подключает библиотеку
`charts/gator-product`; values содержат `catalog.products`, `catalog.resources`,
`catalog.pages`, при необходимости schema `catalog.configMaps` и `role` с
реальными Kubernetes API rules.

В ProductResource укажите target apiVersion/kind/scope, создание и изменение
с canonical inputSchema и mappings, нормализованные статусы/outputs, lookup,
relations и actions. В ProductPage задайте JSON Schema List/Detail/Create/Edit/
Action. Для каждой сущности используется один основной CR.

Продуктовые роли поставляются самим пакетом и агрегируются в общие роли
Kubernetes. `rbac.roleCatalog.bindableRoles` чарта консоли задаёт только список
внешних ClusterRole, которые разрешено назначать владельцам проектов; он не
заменяет правила доступа продукта.

Для изменения видимого каталога не нужны пересборка образа и ветки по GVK.
Новая функция облачного провайдера может потребовать его штатный managed
resource или отдельный оператор. Полный Gated/Operation runtime и резервации
квот не входят в текущий Direct runtime.

Объектное хранилище поставляется пакетом `products/s3/chart`: бакеты, учётки,
ключи и права на конкретные бакеты. Подготовка backend-подключений и границы
доступа находятся в `providers/radosgw/`. См. [установку S3](s3.md) и
[руководство пользователя](../user-guide/s3.md).

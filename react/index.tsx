## 开关：按属性类型决定开/关的值，Boolean 用 true/false，整型用 1/0，其余用 '1'/'0'
#macro(switchValues $f)
#if($f.attrType == 'Boolean')
#set($switchOn = 'true')
#set($switchOff = 'false')
#elseif($f.attrType == 'Integer' || $f.attrType == 'Long' || $f.attrType == 'Short')
#set($switchOn = '1')
#set($switchOff = '0')
#else
#set($switchOn = "'1'")
#set($switchOff = "'0'")
#end
#end
#set($permissionPrefix = "${moduleName}_${functionName}")
#set($permissionPrefix = $permissionPrefix.toLowerCase())
#set($queryInput = false)
#set($queryDict = false)
#set($queryDate = false)
#set($queryRange = false)
#foreach($field in $queryList)
#if($field.queryFormType == 'select' && $field.fieldDict)
#set($queryDict = true)
#elseif($field.queryFormType == 'date' || $field.queryFormType == 'datetime')
#set($queryDate = true)
#elseif($field.queryFormType == 'daterange' || $field.queryFormType == 'datetimerange')
#set($queryDate = true)
#set($queryRange = true)
#else
#set($queryInput = true)
#end
#end
#set($hasSwitch = false)
#foreach($field in $formList)
#if($field.formType == 'switch')
#set($hasSwitch = true)
#end
#end
#set($hasDict = false)
#foreach($field in $gridList)
#if($field.fieldDict)
#set($hasDict = true)
#end
#end
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  delObjs,
  fetchList,
  getObj,
  type ${ClassName}Record,
} from '@/api/${moduleName}/${functionName}'
import { download } from '@/lib/common/download'
import { useSession } from '@/lib/common/session'
import {
  cleanTableFilters,
  countTableFilters,
  sameTableFilters,
} from '@/lib/common/table-filters'
import { useConfirm } from '@/lib/common/use-confirm'
#if($hasDict)
import { useDict } from '@/lib/common/use-dict'
#end
import { useOperation } from '@/lib/common/use-operation'
import { usePageSelection } from '@/lib/hooks/use-page-selection'
import { useTableRefresh } from '@/lib/hooks/use-table-refresh'
#if($queryInput)
import { Input } from '@/components/ui/input'
#end
#if($queryDict)
import { DictSelect } from '@/components/common/dict-select'
#end
#if($hasDict)
import { DictTag } from '@/components/common/dict-tag'
#end
import { ExcelImport } from '@/components/common/excel-import'
import { PageControls, RecordsTable } from '@/components/common/management-ui'
#if($queryDate)
import { SearchDateInput } from '@/components/common/search-date-input'
#end
import {
  SystemActionButton,
  SystemActionGroup,
} from '@/components/common/system-action'
import { TableToolbar } from '@/components/common/table-toolbar'
import { ${ClassName}Form } from './form'

#if($hasDict)
function DictionaryValue({
  type,
  value,
}: {
  type: string
  value: string | number | (string | number)[]
}) {
  const query = useDict(type)
  return <DictTag options={query.data || []} value={value} />
}

#end
#if($queryRange)
// 日期范围：起止都选了才拼出后端的 xxxRange，逗号分隔由 Spring 绑定为 String[]
function withRange(
  search: Record<string, string>,
  key: string,
  part: 'Begin' | 'End',
  value: string
) {
  const next = { ...search, [key + part]: value }
  const begin = next[key + 'Begin']
  const end = next[key + 'End']
  if (begin && end) next[key + 'Range'] = begin + ',' + end
  else delete next[key + 'Range']
  return next
}
const toDateTime = (value: string) =>
  value ? value.replace('T', ' ') + (value.length === 16 ? ':00' : '') : ''

#end
export default function ${ClassName}Page() {
  useTranslation()
  const { refreshing, refresh: refreshTable } = useTableRefresh()
  const permissions = useSession((s) => s.user?.permissions || [])
  const can = (action: string) =>
    permissions.includes('${permissionPrefix}_' + action)
  const confirm = useConfirm()
  const operation = useOperation()
  const [current, setCurrent] = useState(1)
  const [size, setSize] = useState(20)
  const [search, setSearch] = useState<Record<string, string>>({})
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [showSearch, setShowSearch] = useState(true)
  const [selected, setSelected] = usePageSelection([current, size, filters])
  const [form, setForm] = useState<${ClassName}Record>()
  const selectable = can('del') || can('export')
  const query = useQuery({
    queryKey: ['${moduleName}', '${functionName}', current, size, filters],
    queryFn: () => fetchList(cleanTableFilters({ current, size, ...filters })),
  })
  async function refresh() {
    setSelected([])
    await query.refetch()
  }
  async function remove(ids: string[]) {
    const confirmed = await confirm({
      description: t('components.common:deleteCountTitleRecords', {
        count: ids.length,
        title: '${tableComment}',
      }),
      destructive: true,
    })
    if (!confirmed) return
    await operation.run(async () => {
      await delObjs(ids)
      setSelected([])
      if (current > 1 && ids.length === query.data?.records.length)
        setCurrent(current - 1)
      else await refresh()
    }, t('common:messageDeleteSuccess'))
  }
  return (
    <div className='flex min-w-0 flex-col gap-3 p-3 sm:p-4'>
      <TableToolbar
        showSearch={showSearch}
        onShowSearch={setShowSearch}
        pending={query.isFetching || refreshing}
        onRefresh={() => refreshTable(refresh)}
        selectedCount={selectable ? selected.length : undefined}
        onClearSelection={() => setSelected([])}
        filterCount={countTableFilters(filters)}
        actions={
          <>
            {can('add') && (
              <SystemActionButton
                action='add'
                disabled={operation.busy}
#if($hasSwitch)
                onClick={() =>
                  setForm({
#foreach($field in $formList)
#if($field.formType == 'switch')
#switchValues($field)
                    ${field.attrName}: $switchOff,
#end
#end
                  })
                }
#else
                onClick={() => setForm({})}
#end
              >
                {t('common:actionCreate')}
              </SystemActionButton>
            )}
            {can('del') && (
              <SystemActionButton
                action='delete'
                variant='outline'
                disabled={
                  operation.busy ||
                  query.isFetching ||
                  !!query.error ||
                  !selected.length
                }
                onClick={() => remove(selected)}
              >
                {t('components.common:batchDelete')}
              </SystemActionButton>
            )}
            {can('export') && (
              <ExcelImport
                withIcons
                url='/${moduleName}/${functionName}/import'
                template='/admin/sys-file/local/file/${functionName}.xlsx'
                onSuccess={refresh}
              />
            )}
            {can('export') && (
              <SystemActionButton
                action='download'
                variant='outline'
                disabled={operation.busy}
                onClick={() =>
                  operation.run(() =>
                    download(
                      '/${moduleName}/${functionName}/export',
                      cleanTableFilters({ ...filters, ids: selected }),
                      '${functionName}.xlsx'
                    )
                  )
                }
              >
                {t('common:actionExport')}
              </SystemActionButton>
            )}
          </>
        }
        search={
          <form
            className='flex flex-wrap gap-2'
            onSubmit={(event) => {
              event.preventDefault()
              setCurrent(1)
              setSelected([])
              setFilters({ ...search })
              if (current === 1 && sameTableFilters(filters, search))
                void refresh()
            }}
          >
#foreach($field in $queryList)
#if($field.formType.startsWith('org-'))#set($queryKey = "${field.attrName}Keyword")#else#set($queryKey = $field.attrName)#end
#if($field.queryFormType == 'select' && $field.fieldDict)
            <DictSelect
              type='${field.fieldDict}'
              label='${field.fieldComment}'
              placeholder='${field.fieldComment}'
              all
              value={search.${field.attrName} ?? ''}
              onChange={(value) => setSearch({ ...search, ${field.attrName}: value })}
            />
#elseif($field.queryFormType == 'daterange' || $field.queryFormType == 'datetimerange')
#set($rangeType = "#if($field.queryFormType == 'datetimerange')datetime-local#{else}date#end")
#foreach($part in ['Begin', 'End'])
            <SearchDateInput
              label='${field.fieldComment}#if($part == 'Begin')起#{else}止#end'
              type='${rangeType}'
              value={(search.${field.attrName}${part} ?? '').replace(' ', 'T')}
              onChange={(event) =>
                setSearch(
                  withRange(
                    search,
                    '${field.attrName}',
                    '${part}',
#if($field.queryFormType == 'datetimerange')
                    toDateTime(event.target.value)
#else
                    event.target.value
#end
                  )
                )
              }
            />
#end
#elseif($field.queryFormType == 'date' || $field.queryFormType == 'datetime')
            <SearchDateInput
              label='${field.fieldComment}'
              type='#if($field.queryFormType == "datetime")datetime-local#{else}date#end'
              value={(search.${field.attrName} ?? '').replace(' ', 'T')}
              onChange={(event) =>
                setSearch({
                  ...search,
                  ${field.attrName}: event.target.value.replace('T', ' '),
                })
              }
            />
#else
            <Input
              className='w-48'
              aria-label='${field.fieldComment}'
              placeholder='${field.fieldComment}'
              value={search.${queryKey} ?? ''}
              onChange={(event) =>
                setSearch({ ...search, ${queryKey}: event.target.value })
              }
            />
#end
#end
            <SystemActionButton action='search' type='submit' variant='outline'>
              {t('common:actionSearch')}
            </SystemActionButton>
            <SystemActionButton
              action='reset'
              type='button'
              variant='ghost'
              onClick={() => {
                setSearch({})
                setFilters({})
                setCurrent(1)
                setSelected([])
                if (current === 1 && !Object.keys(filters).length)
                  void refresh()
              }}
            >
              {t('common:actionReset')}
            </SystemActionButton>
          </form>
        }
      />
      <RecordsTable
        rows={query.data?.records || []}
        rowKey={(row) => String(row.${pk.attrName})}
        selected={selected}
        onSelect={selectable ? setSelected : undefined}
        pending={query.isPending}
        error={query.error}
        onRetry={refresh}
        selectionDisabled={query.isFetching || refreshing || operation.busy}
        columns={[
#foreach($field in $gridList)
#switchValues($field)
          {
            label: '${field.fieldComment}',
            width: 180,
#if($field.formType.startsWith('org-'))
            cell: (row) =>
              (row.${field.attrName} ?? []).map((item) => item.name).join('、'),
#elseif($field.fieldDict)
            cell: (row) => (
              <DictionaryValue type='${field.fieldDict}' value={row.${field.attrName} ?? ''} />
            ),
#elseif($field.formType == 'switch')
            cell: (row) =>
              String(row.${field.attrName}) === String($switchOn)
                ? t('common:yes')
                : t('common:no'),
#else
            cell: (row) => String(row.${field.attrName} ?? ''),
#end
          },
#end
          {
            label: t('common:actionActions'),
            width: 180,
            truncate: false,
            cell: (row) => (
              <SystemActionGroup>
                {can('edit') && (
                  <SystemActionButton
                    action='edit'
                    compact
                    size='sm'
                    variant='ghost'
                    disabled={operation.busy}
                    onClick={() =>
                      operation.run(async () => {
                        const records = await getObj({
                          ${pk.attrName}: row.${pk.attrName},
                        })
                        if (!records?.length)
                          throw new Error(
                            t(
                              'components.common:theRecordDoesNotExistOrWasDeleted'
                            )
                          )
                        setForm(records[0])
                      })
                    }
                  >
                    {t('common:actionEdit')}
                  </SystemActionButton>
                )}
                {can('del') && (
                  <SystemActionButton
                    action='delete'
                    compact
                    size='sm'
                    variant='ghost'
                    disabled={operation.busy}
                    onClick={() => remove([String(row.${pk.attrName})])}
                  >
                    {t('common:actionDelete')}
                  </SystemActionButton>
                )}
              </SystemActionGroup>
            ),
          },
        ]}
      />
      <PageControls
        current={current}
        size={size}
        total={query.data?.total || 0}
        disabled={query.isFetching}
        pending={query.isPending || query.isFetching || !!query.error}
        onChange={setCurrent}
        onSizeChange={(value) => {
          setSize(value)
          setCurrent(1)
        }}
      />
      {form && (
        <${ClassName}Form
          initial={form}
          onClose={() => setForm(undefined)}
          onSaved={async () => {
            setForm(undefined)
            await refresh()
          }}
        />
      )}
    </div>
  )
}

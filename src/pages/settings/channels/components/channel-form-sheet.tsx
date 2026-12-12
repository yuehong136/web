import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useForm, type Resolver } from 'react-hook-form'
import { toast } from 'sonner'
import type { RenderableProviderManifest, ChatChannel } from '@/api/channel'
import {
  buildChannelMutationPayload,
  channelAPI,
  channelErrorMessageKey,
  supportsQrPairing,
} from '@/api/channel'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  channelKeys,
  useFetchChannelDetail,
  useFetchChannelRuntime,
  useSaveChannel,
  useVerifyChannel,
} from '@/hooks/use-channel-request'
import {
  createChannelFormSchema,
  getChannelFormDefaults,
  type ChannelFormValues,
} from '../form-model'
import { assembleConfig } from '../form-spec'
import { BindingFields } from './binding-fields'
import { ChannelRuntimeBanner } from './channel-runtime-banner'
import { ProviderFields } from './provider-fields'

interface ChannelFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  providers: RenderableProviderManifest[]
  channel: ChatChannel | null
  initialProvider?: string
}

export const ChannelFormSheet = ({
  open,
  onOpenChange,
  providers,
  channel,
  initialProvider,
}: ChannelFormSheetProps) => {
  const { t } = useTranslation()
  const detailQuery = useFetchChannelDetail(open ? (channel?.id ?? null) : null)
  const currentChannel = detailQuery.data ?? channel
  const provider =
    currentChannel?.channel ?? initialProvider ?? providers[0]?.provider ?? ''
  const secretConfigured = currentChannel?.secret.configured ?? false

  // Validation, rendering and submission must agree even when a manifest disappears.
  const [pendingProvider, setPendingProvider] = useState<string | null>(null)
  const activeManifest = providers.find(
    (item) => item.provider === (pendingProvider ?? provider),
  )
  const qrPairing = supportsQrPairing(activeManifest)
  const fields = useMemo(
    () => activeManifest?.form.fields ?? [],
    [activeManifest],
  )

  const defaults = useMemo(
    () =>
      getChannelFormDefaults(
        fields,
        activeManifest?.provider ?? '',
        currentChannel,
      ),
    [fields, activeManifest?.provider, currentChannel],
  )
  const schema = useMemo(
    () =>
      createChannelFormSchema(
        fields,
        secretConfigured,
        t('channel.validation.required'),
        defaults.config,
      ),
    [fields, secretConfigured, t, defaults.config],
  )
  const form = useForm<ChannelFormValues>({
    resolver: zodResolver(schema) as Resolver<ChannelFormValues>,
    defaultValues: defaults,
  })
  const saveMutation = useSaveChannel()
  const verifyMutation = useVerifyChannel()
  const queryClient = useQueryClient()
  const runtimeQuery = useFetchChannelRuntime(
    currentChannel?.id ?? null,
    open && Boolean(currentChannel),
  )

  // Key resets by ID. A background refetch must not erase unsaved secrets.
  const currentChannelRef = useRef(currentChannel)
  useLayoutEffect(() => {
    currentChannelRef.current = currentChannel
  }, [currentChannel])
  const currentChannelId = currentChannel?.id ?? null
  const isDirty = form.formState.isDirty
  useEffect(() => {
    if (!open || isDirty) return
    form.reset(
      getChannelFormDefaults(
        fields,
        activeManifest?.provider ?? '',
        currentChannelRef.current,
      ),
    )
  }, [currentChannelId, form, fields, activeManifest?.provider, open, isDirty])

  const handleProviderChange = (nextProvider: string) => {
    const nextManifest = providers.find(
      (item) => item.provider === nextProvider,
    )
    const defaults = getChannelFormDefaults(
      nextManifest?.form.fields ?? [],
      nextProvider,
    )
    setPendingProvider(nextProvider)
    form.setValue('provider', nextProvider, { shouldValidate: true })
    form.setValue('config', defaults.config)
    form.setValue('secrets', defaults.secrets)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPendingProvider(null)
      form.reset(
        getChannelFormDefaults(
          fields,
          activeManifest?.provider ?? '',
          currentChannel,
        ),
      )
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = form.handleSubmit(async (values) => {
    if (!activeManifest || activeManifest.provider !== values.provider) return
    // An edit must not re-enable a channel somebody just switched off.
    let bindingEnabled = false
    if (currentChannel) {
      try {
        const fresh = await queryClient.fetchQuery({
          queryKey: channelKeys.detail(currentChannel.id),
          queryFn: () => channelAPI.get(currentChannel.id),
          staleTime: 0,
          retry: false,
        })
        bindingEnabled = fresh.binding?.enabled ?? false
      } catch (error) {
        toast.error(
          t(channelErrorMessageKey(error, 'channel.messages.readFailed')),
        )
        return
      }
    }

    const payload = buildChannelMutationPayload(
      {
        name: values.name,
        provider: values.provider,
        // The nested config is assembled from the server's field paths, so
        // nothing here knows what any provider's fields are called.
        config: assembleConfig(fields, values),
        targetType: values.targetType,
        targetId: values.targetId,
        targetRevisionId: values.targetRevisionId,
        privateChatOnly: values.privateChatOnly,
        bindingEnabled,
      },
      currentChannel ? 'update' : 'create',
    )

    try {
      await saveMutation.mutateAsync({ id: currentChannel?.id, payload })
      toast.success(
        t(
          currentChannel
            ? 'channel.messages.updated'
            : qrPairing
              ? 'channel.pairing.saved'
              : 'channel.messages.saved',
        ),
      )
      handleOpenChange(false)
    } catch (error) {
      toast.error(
        t(channelErrorMessageKey(error, 'channel.messages.saveFailed')),
      )
    }
  })

  // Only the credential already held by the server can be verified.
  const handleVerify = async () => {
    if (!currentChannel) return
    try {
      await verifyMutation.mutateAsync(currentChannel.id)
      toast.success(t('channel.messages.verifyPassed'))
    } catch (error) {
      // Every outcome keeps its own message. `unreachable` in particular must
      // not read as a rejection: the credential may be perfectly good.
      toast.error(
        t(channelErrorMessageKey(error, 'channel.messages.verifyFailed')),
      )
    }
  }

  const isLoading = Boolean(channel) && detailQuery.isLoading
  const runtime = runtimeQuery.data ?? currentChannel?.runtime

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b border-line-subtle p-space-lg pr-space-2xl">
          <SheetTitle>
            {currentChannel
              ? t('channel.form.editTitle')
              : t('channel.form.createTitle')}
          </SheetTitle>
          <SheetDescription>
            {t(
              qrPairing
                ? 'channel.pairing.setup'
                : currentChannel
                  ? 'channel.form.editDescription'
                  : 'channel.form.description',
            )}
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div
            className="flex flex-1 items-center justify-center"
            aria-busy="true"
          >
            <Loader2 className="size-icon-lg animate-spin text-fg-muted" />
            <span className="sr-only">{t('channel.states.loading')}</span>
          </div>
        ) : (
          <Form {...form}>
            <form
              id="channel-form"
              className="scroll-area flex-1 space-y-space-lg overflow-y-auto p-space-lg"
              onSubmit={handleSubmit}
              noValidate
            >
              {currentChannel ? (
                <ChannelRuntimeBanner runtime={runtime} />
              ) : null}

              <section
                className="space-y-space-base"
                aria-labelledby="channel-basic-heading"
              >
                <h3
                  id="channel-basic-heading"
                  className="font-semibold text-fg"
                >
                  {t('channel.form.basicSection')}
                </h3>
                <FormField<ChannelFormValues, 'name'>
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>
                        {t('channel.fields.name.label')}
                      </FormLabel>
                      <FormControl>
                        <Input {...field} autoComplete="off" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField<ChannelFormValues, 'provider'>
                  name="provider"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>
                        {t('channel.fields.provider.label')}
                      </FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={handleProviderChange}
                        disabled={Boolean(currentChannel)}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {providers.map((item) => (
                            <SelectItem
                              key={item.provider}
                              value={item.provider}
                            >
                              {t(`channel.providers.${item.provider}.name`, {
                                defaultValue: item.display_name,
                              })}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>

              {!qrPairing && (
                <section
                  className="space-y-space-base"
                  aria-labelledby="channel-provider-heading"
                >
                  <h3
                    id="channel-provider-heading"
                    className="font-semibold text-fg"
                  >
                    {t('channel.form.connectionSection')}
                  </h3>
                  <ProviderFields
                    fields={fields}
                    secretConfigured={secretConfigured}
                    storedConfig={defaults.config}
                  />
                </section>
              )}
              <section
                className="space-y-space-base"
                aria-labelledby="channel-binding-heading"
              >
                <h3
                  id="channel-binding-heading"
                  className="font-semibold text-fg"
                >
                  {t('channel.form.bindingSection')}
                </h3>
                <BindingFields />
              </section>
            </form>
          </Form>
        )}

        <SheetFooter className="border-t border-line-subtle p-space-lg">
          {currentChannel && !qrPairing ? (
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              onClick={handleVerify}
              disabled={verifyMutation.isPending || verifyMutation.coolingDown}
            >
              {verifyMutation.isPending ? (
                <Loader2
                  className="size-icon-sm animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              {verifyMutation.isPending
                ? t('channel.actions.verifying')
                : t('channel.actions.verify')}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            {t('channel.actions.cancel')}
          </Button>
          <Button
            type="submit"
            form="channel-form"
            disabled={
              !activeManifest ||
              isLoading ||
              form.formState.isSubmitting ||
              saveMutation.isPending
            }
          >
            {saveMutation.isPending ? (
              <Loader2
                className="size-icon-sm animate-spin"
                aria-hidden="true"
              />
            ) : null}
            {t(
              currentChannel
                ? 'channel.actions.saveChanges'
                : 'channel.actions.saveDraft',
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

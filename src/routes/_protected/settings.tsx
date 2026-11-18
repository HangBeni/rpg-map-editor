import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Outlet,
  useLocation,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import {
  Crop,
  ImagePlus,
  KeyRound,
  Library,
  Pencil,
  ShieldCheck,
  Trash2,
  User,
  UserPen,
} from 'lucide-react';
import { useState } from 'react';

import { ApiKeysDialog } from '@/components/settings/api-keys-dialog';
import { ChangePasswordDialog } from '@/components/settings/change-password-dialog';
import { DeleteAccountDialog } from '@/components/settings/delete-account-dialog';
import SettingsSection, {
  SettingsRow,
} from '@/components/settings/settings-section';
import { UpdateNameDialog } from '@/components/settings/update-name-dialog';
import { UpdatePictureDialog } from '@/components/settings/update-picture-dialog';
import { UpdateUsernameDialog } from '@/components/settings/update-username-dialog';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';

export const Route = createFileRoute('/_protected/settings')({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { pathname } = useLocation();
  const { auth, trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate({ from: '/settings' });
  const { data: me } = useQuery(
    trpc.user.me.queryOptions(undefined, {
      initialData: auth
        ? {
            id: auth.user.id,
            name: auth.user.name,
            email: auth.user.email,
            username: null,
            displayUsername: null,
            showName: false,
            image: null,
          }
        : undefined,
    })
  );
  const updateShowName = useMutation({
    ...trpc.user.updateShowName.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries(trpc.user.me.queryOptions());
    },
  });
  const [showUpdatePictureDialog, setShowUpdatePictureDialog] = useState(false);
  const [showUpdateNameDialog, setShowUpdateNameDialog] = useState(false);
  const [showUpdateUsernameDialog, setShowUpdateUsernameDialog] =
    useState(false);
  const [showChangePasswordDialog, setShowChangePasswordDialog] =
    useState(false);
  const [showDeleteAccountDialog, setShowDeleteAccountDialog] = useState(false);
  const [showApiKeysDialog, setShowApiKeysDialog] = useState(false);

  if (!me) return null;

  if (pathname === '/settings/assets') {
    return <Outlet />;
  }

  return (
    <div className='settings-workspace mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-5 px-4 py-5 **:focus-visible:transition-none! **:data-[slot=button]:shadow-none! **:data-[slot=button]:transition-none! **:data-[slot=input]:shadow-none! motion-reduce:**:animate-none! motion-reduce:**:transition-none! motion-reduce:**:data-[slot=button]:transform-none! sm:px-6 sm:py-6 [&_[data-slot=button][data-variant=outline]]:border-border!'>
      <header>
        <div className='min-w-0 space-y-1'>
          <h1 className='min-w-0 text-2xl font-semibold text-balance wrap-break-word'>{t`Settings`}</h1>
          <p className='text-sm text-muted-foreground sm:text-base'>
            {t`Manage your profile, password and account.`}
          </p>
        </div>
      </header>

      <div>
        <SettingsSection
          id='profile'
          icon={User}
          title={t`Profile`}
          description={t`Your identity across maps and sessions.`}>
          <div className='flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between'>
            <div className='flex min-w-0 items-center gap-3'>
              <Avatar
                src={me.image}
                name={me.name}
                className='size-11 shrink-0 text-base'
              />
              <div className='min-w-0 space-y-1'>
                <p className='truncate text-sm font-medium sm:text-base'>
                  {me.name}
                </p>
                <p className='text-sm wrap-anywhere text-muted-foreground'>
                  {me.email}
                </p>
              </div>
            </div>
            <div className='flex flex-wrap gap-2 sm:shrink-0 sm:flex-col'>
              <Button
                type='button'
                variant='outline'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => setShowUpdatePictureDialog(true)}>
                <ImagePlus className='size-4' />
                {t`Update picture`}
              </Button>
              {me.image && (
                <Button
                  type='button'
                  variant='outline'
                  className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                  onClick={() => navigate({ to: '/avatar' })}>
                  <Crop className='size-4' />
                  {t`Crop and rotate`}
                </Button>
              )}
            </div>
          </div>
          <Separator />
          <SettingsRow
            title={t`Name`}
            description={t`Your display name, shown to other users.`}
            value={me.name}
            action={
              <Button
                type='button'
                variant='outline'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => setShowUpdateNameDialog(true)}>
                <Pencil className='size-4' />
                {t`Change name`}
              </Button>
            }
          />
          <Separator />
          <SettingsRow
            title={t`Username`}
            description={t`The unique handle you sign in with.`}
            value={me.displayUsername ?? me.username ?? undefined}
            action={
              <Button
                type='button'
                variant='outline'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => setShowUpdateUsernameDialog(true)}>
                <UserPen className='size-4' />
                {t`Change username`}
              </Button>
            }
          />
          <Separator />
          <SettingsRow
            title={t`Show name`}
            description={t`Display your name beside your username, like username (name).`}
            actionClassName='min-h-11'
            action={
              <Switch
                className='relative transition-none! before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[""]'
                aria-label={t`Show name`}
                checked={!!me.showName}
                disabled={updateShowName.isPending}
                onCheckedChange={(value) => updateShowName.mutate(value)}
              />
            }
          />
        </SettingsSection>

        <SettingsSection
          id='assets'
          icon={Library}
          title={t`Assets`}
          description={t`Tiles, tokens, backgrounds, models, audio, and GM helpers you uploaded.`}>
          <SettingsRow
            title={t`Asset library`}
            description={t`Browse, rename, and delete your uploaded media.`}
            action={
              <Button
                type='button'
                variant='outline'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => navigate({ to: '/settings/assets' })}>
                <Library className='size-4' />
                {t`Manage assets`}
              </Button>
            }
          />
        </SettingsSection>

        <SettingsSection
          id='security'
          icon={ShieldCheck}
          title={t`Security`}
          description={t`Manage access to your account.`}>
          <SettingsRow
            title={t`Password`}
            description={t`Change your password for future sign-ins.`}
            action={
              <Button
                type='button'
                variant='outline'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => setShowChangePasswordDialog(true)}>
                <KeyRound className='size-4' />
                {t`Change password`}
              </Button>
            }
          />
        </SettingsSection>

        {import.meta.env.DEV && (
          <SettingsSection
            id='api-keys'
            icon={KeyRound}
            title={
              <>
                {t`API keys`}
                <Badge
                  variant='outline'
                  className='border-amber-600/40 bg-amber-500/10 text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300'>
                  {t`dev only`}
                </Badge>
              </>
            }
            description={t`Keys for the ocli command line tool and the OpenAPI endpoints. Development only, never use them in production.`}>
            <SettingsRow
              title={t`Manage API keys`}
              description={t`Create, list, and revoke the keys the CLI uses to call the API on your behalf.`}
              action={
                <Button
                  type='button'
                  variant='outline'
                  className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                  onClick={() => setShowApiKeysDialog((o) => !o)}>
                  <KeyRound className='size-4' />
                  {t`Manage`}
                </Button>
              }
            />
          </SettingsSection>
        )}

        <SettingsSection
          id='danger-zone'
          icon={Trash2}
          title={t`Danger zone`}
          description={t`Permanent account actions.`}>
          <SettingsRow
            title={t`Delete account`}
            description={t`Permanently delete your account and remove your active sessions.`}
            action={
              <Button
                type='button'
                variant='destructive'
                className='min-h-11 w-full sm:min-h-9 sm:w-auto pointer-coarse:min-h-11'
                onClick={() => setShowDeleteAccountDialog(true)}>
                <Trash2 className='size-4' />
                {t`Delete account`}
              </Button>
            }
          />
        </SettingsSection>
      </div>

      <UpdatePictureDialog
        open={showUpdatePictureDialog}
        setOpen={setShowUpdatePictureDialog}
      />
      <UpdateNameDialog
        name={me.name}
        open={showUpdateNameDialog}
        setOpen={setShowUpdateNameDialog}
      />
      <UpdateUsernameDialog
        username={me.displayUsername ?? me.username}
        open={showUpdateUsernameDialog}
        setOpen={setShowUpdateUsernameDialog}
      />
      <ChangePasswordDialog
        open={showChangePasswordDialog}
        setOpen={setShowChangePasswordDialog}
      />
      <DeleteAccountDialog
        open={showDeleteAccountDialog}
        setOpen={setShowDeleteAccountDialog}
      />
      {import.meta.env.DEV && (
        <ApiKeysDialog
          open={showApiKeysDialog}
          setOpen={setShowApiKeysDialog}
        />
      )}
    </div>
  );
}

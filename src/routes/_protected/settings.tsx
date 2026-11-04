/* Hallmark · v1.1.0 · pre-emit critique: P4 H4 E4 S5 R5 V4
 * macrostructure: sectioned settings ledger (profile · security · danger zone)
 * theme: house (pxl Realm Forge, dashboard pxl-page-heading) · nav: in-app navbar avatar · motion: none
 */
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

import { ChangePasswordDialog } from '@/components/settings/change-password-dialog';
import { DeleteAccountDialog } from '@/components/settings/delete-account-dialog';
import SettingsSection, {
  SettingsRow,
} from '@/components/settings/settings-section';
import { UpdateNameDialog } from '@/components/settings/update-name-dialog';
import { UpdatePictureDialog } from '@/components/settings/update-picture-dialog';
import { UpdateUsernameDialog } from '@/components/settings/update-username-dialog';
import { Avatar } from '@/components/ui/avatar';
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
    onSuccess: () => {
      void queryClient.invalidateQueries(trpc.user.me.queryOptions());
    },
  });
  const [showUpdatePictureDialog, setShowUpdatePictureDialog] = useState(false);
  const [showUpdateNameDialog, setShowUpdateNameDialog] = useState(false);
  const [showUpdateUsernameDialog, setShowUpdateUsernameDialog] =
    useState(false);
  const [showChangePasswordDialog, setShowChangePasswordDialog] =
    useState(false);
  const [showDeleteAccountDialog, setShowDeleteAccountDialog] = useState(false);

  if (!me) return null;

  if (pathname === '/settings/assets') {
    return <Outlet />;
  }

  return (
    <div className='mx-auto flex w-full max-w-160 flex-1 flex-col gap-8 px-5 py-6 sm:p-8'>
      <header className='pxl-page-heading flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between'>
        <div className='space-y-1'>
          <h1 className='text-4xl tracking-tight sm:text-5xl'>{t`Settings`}</h1>
          <p className='text-sm text-muted-foreground sm:text-base'>
            {t`Manage your profile, password and account.`}
          </p>
        </div>
      </header>

      <div className='space-y-8'>
        <SettingsSection
          id='profile'
          icon={User}
          title={t`Profile`}
          description={t`Your identity across maps and sessions.`}>
          <div className='flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6'>
            <div className='flex min-w-0 items-center gap-4'>
              <Avatar
                src={me.image}
                name={me.name}
                className='size-14 shrink-0 text-base'
              />
              <div className='min-w-0 space-y-1'>
                <p className='truncate text-sm font-medium sm:text-base'>
                  {me.name}
                </p>
                <p className='truncate text-sm text-muted-foreground'>
                  {me.email}
                </p>
              </div>
            </div>
            <div className='flex w-full flex-col gap-2 sm:w-auto'>
              <Button
                type='button'
                variant='outline'
                className='w-full sm:w-auto'
                onClick={() => setShowUpdatePictureDialog(true)}>
                <ImagePlus className='size-4' />
                {t`Update picture`}
              </Button>
              {me.image && (
                <Button
                  type='button'
                  variant='outline'
                  className='w-full sm:w-auto'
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
            action={
              <Button
                type='button'
                variant='outline'
                className='w-full sm:w-auto'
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
            action={
              <Button
                type='button'
                variant='outline'
                className='w-full sm:w-auto'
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
            action={
              <Switch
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
                className='w-full sm:w-auto'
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
                className='w-full sm:w-auto'
                onClick={() => setShowChangePasswordDialog(true)}>
                <KeyRound className='size-4' />
                {t`Change password`}
              </Button>
            }
          />
        </SettingsSection>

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
                className='w-full sm:w-auto'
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
    </div>
  );
}

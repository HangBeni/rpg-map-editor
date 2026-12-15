import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import {
  ChevronRight,
  Crop,
  ImagePlus,
  KeyRound,
  Library,
  Pencil,
  ShieldCheck,
  Trash2,
  User,
  UserPen,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';

import { ApiKeysDialog } from '@/components/settings/api-keys-dialog';
import { ChangeEmailDialog } from '@/components/settings/change-email-dialog';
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
import { Switch } from '@/components/ui/switch';
import { getUserDisplayLabel } from '@/utils/name';

export const Route = createFileRoute('/_protected/settings')({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { pathname, searchStr } = useLocation();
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

  const params = new URLSearchParams(searchStr);
  const username = me.displayUsername ?? me.username;
  const editButtonClass =
    'min-h-11 max-sm:w-11 sm:min-h-9 pointer-coarse:min-h-11';
  return (
    <div className='settings-workspace mx-auto w-full max-w-5xl px-4 py-5 sm:px-7 sm:py-8'>
      <header className='mb-5 flex items-center gap-5 sm:mb-7'>
        <h1 className='font-ornament text-3xl tracking-tight sm:text-4xl'>{t`Settings`}</h1>
        <span
          aria-hidden
          className='h-1 flex-1 border-y border-border before:block before:size-2 before:-translate-y-0.75 before:rotate-45 before:bg-primary'
        />
      </header>

      <div className='grid min-w-0 items-start gap-5 md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8'>
        <div className='min-w-0 space-y-5'>
          <div className='pxl-panel bg-card text-center'>
            <div className='relative h-20 border-b-2 border-[var(--pxl-edge)] bg-[#171537] md:h-36'>
              <img
                src='/token-horizon.png'
                alt=''
                data-pixel
                className='size-full object-cover object-center'
              />
              <Avatar
                key={me.image}
                src={me.image}
                name={me.name}
                className='absolute bottom-0 left-1/2 size-20 -translate-x-1/2 translate-y-1/3 border-4 border-double border-[#e9bd65] bg-[#242238] font-ornament text-3xl text-[#fff4db] ring-4 ring-[#171537]/80 md:size-24 md:text-4xl'
              />
            </div>
            <div className='px-4 pt-10 pb-5 md:pt-12'>
              <p className='text-xl font-semibold wrap-anywhere'>{me.name}</p>
              <div className='mt-4 flex flex-wrap justify-center gap-3 md:flex-col'>
                <Button
                  type='button'
                  variant='outline'
                  className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
                  onClick={() => setShowUpdatePictureDialog(true)}>
                  <ImagePlus />
                  {t`Update picture`}
                </Button>
                {me.image && (
                  <Button
                    type='button'
                    variant='ghost'
                    className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
                    onClick={() => navigate({ to: '/avatar' })}>
                    <Crop />
                    {t`Crop and rotate`}
                  </Button>
                )}
              </div>
            </div>
          </div>
          <Link
            id='assets'
            to='/settings/assets'
            className='flex items-center gap-3 border-y border-border/70 py-3 hover:text-primary md:py-4'>
            <Library className='size-5 shrink-0 text-primary' />
            <span className='min-w-0'>
              <span className='block font-semibold'>{t`Asset library`}</span>
              <span className='mt-1 hidden text-sm text-muted-foreground md:block'>{t`Browse, rename, and delete your uploaded media.`}</span>
            </span>
            <ChevronRight className='ml-auto size-4 shrink-0' />
          </Link>
        </div>

        <div className='min-w-0'>
          <div className='pxl-panel divide-y bg-card'>
            <SettingsSection id='profile' icon={User} title={t`Profile`}>
              <SettingsRow
                title={t`Name`}
                description={me.name}
                action={
                  <Button
                    type='button'
                    variant='ghost'
                    title={t`Change name`}
                    className={editButtonClass}
                    onClick={() => setShowUpdateNameDialog(true)}>
                    <Pencil />
                    <span className='max-sm:sr-only'>{t`Change name`}</span>
                  </Button>
                }
              />
              <SettingsRow
                title={t`Username`}
                description={username || t`No username set`}
                action={
                  <Button
                    type='button'
                    variant='ghost'
                    title={t`Change username`}
                    className={editButtonClass}
                    onClick={() => setShowUpdateUsernameDialog(true)}>
                    <UserPen />
                    <span className='max-sm:sr-only'>{t`Change username`}</span>
                  </Button>
                }
              />
              <SettingsRow
                title={
                  <label
                    htmlFor='show-name'
                    className='cursor-pointer'>{t`Show name beside username`}</label>
                }
                description={
                  <div
                    id='name-preview'
                    aria-live='polite'
                    className='flex items-center gap-2'>
                    <UsersRound aria-hidden className='size-4 shrink-0' />
                    <span>
                      <span className='sr-only'>{t`Preview`} </span>
                      {getUserDisplayLabel(me)}
                    </span>
                  </div>
                }
                action={
                  <Switch
                    id='show-name'
                    aria-describedby='name-preview'
                    className='relative mr-1.5 before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2'
                    checked={!!me.showName}
                    disabled={updateShowName.isPending}
                    onCheckedChange={(value) => updateShowName.mutate(value)}
                  />
                }
              />
            </SettingsSection>
            <SettingsSection
              id='security'
              icon={ShieldCheck}
              title={t`Security`}>
              <SettingsRow
                title={t`Email`}
                description={me.email}
                action={<ChangeEmailDialog email={me.email} />}
              />
              {params.has('emailChange') && params.has('error') && (
                <p role='alert' className='py-3 text-sm text-destructive'>
                  {t`This email change link could not be verified. Request a new link.`}
                </p>
              )}
              <SettingsRow
                title={t`Password`}
                description={t`Change your password for future sign-ins.`}
                stackOnMobile
                action={
                  <Button
                    type='button'
                    variant='ghost'
                    className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
                    onClick={() => setShowChangePasswordDialog(true)}>
                    <KeyRound />
                    {t`Change password`}
                  </Button>
                }
              />
              {import.meta.env.DEV && (
                <SettingsRow
                  id='api-keys'
                  title={
                    <span className='flex flex-wrap items-center gap-2'>
                      {t`API keys`}
                      <Badge
                        variant='outline'
                        className='border-amber-600/40 bg-amber-500/10 text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300'>
                        {t`dev only`}
                      </Badge>
                    </span>
                  }
                  description={t`Keys for the ocli command line tool and the OpenAPI endpoints. Development only, never use them in production.`}
                  stackOnMobile
                  action={
                    <Button
                      type='button'
                      variant='ghost'
                      className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
                      onClick={() => setShowApiKeysDialog(true)}>
                      <KeyRound />
                      {t`Manage API keys`}
                    </Button>
                  }
                />
              )}
            </SettingsSection>
          </div>

          <section
            id='danger-zone'
            aria-label={t`Danger zone`}
            className='mt-7 border-t border-destructive/40'>
            <SettingsRow
              title={<span className='text-destructive'>{t`Danger zone`}</span>}
              description={t`Permanently delete your account and remove your active sessions.`}
              stackOnMobile
              action={
                <Button
                  type='button'
                  variant='ghost'
                  className='min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:min-h-9 pointer-coarse:min-h-11'
                  onClick={() => setShowDeleteAccountDialog(true)}>
                  <Trash2 />
                  {t`Delete account`}
                </Button>
              }
            />
          </section>
        </div>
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
        username={username}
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

import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { Sparkle, Swords } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { LanguageSwitcher } from '@/components/language-switcher';
import { MapTeaser } from '@/components/map-teaser';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';
import { getActiveSession } from '@/server/active-session';
import { clientEnv } from '@/utils/client-env';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context: { auth } }) => {
    if (!auth?.user.isAnonymous) return { noActiveSession: false };
    const sessionId = await getActiveSession();
    if (sessionId)
      throw redirect({ to: '/session/$sessionId', params: { sessionId } });
    return { noActiveSession: true };
  },
  loader: ({ context: { i18n } }) => ({
    title: `Realm Forge — ${i18n._(msg`RPG map editor & live tabletop sessions`)}`,
    description: i18n._(
      msg`Create pixel maps for tabletop RPGs. Prepare tokens and private GM notes, reveal fog of war and play together in live, synchronized sessions with Realm Forge.`
    ),
    locale: i18n.locale,
  }),
  head: ({ loaderData }) => {
    const url = new URL('/', clientEnv.VITE_PUBLIC_AUTH_BASE_URL).href;
    const image = new URL('/og-image.png', url).href;
    return {
      meta: [
        { title: loaderData?.title },
        { name: 'description', content: loaderData?.description },
        { name: 'robots', content: 'index, follow, max-image-preview:large' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Realm Forge' },
        { property: 'og:title', content: loaderData?.title },
        { property: 'og:description', content: loaderData?.description },
        { property: 'og:url', content: url },
        {
          property: 'og:locale',
          content: loaderData?.locale === 'hu' ? 'hu_HU' : 'en_GB',
        },
        { property: 'og:image', content: image },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        {
          property: 'og:image:alt',
          content: loaderData?.title,
        },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: loaderData?.title },
        { name: 'twitter:description', content: loaderData?.description },
        { name: 'twitter:image', content: image },
        {
          name: 'twitter:image:alt',
          content: loaderData?.title,
        },
      ],
      links: [{ rel: 'canonical', href: url }],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Realm Forge',
            description: loaderData?.description,
            inLanguage: loaderData?.locale,
            url,
          }),
        },
      ],
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { auth, noActiveSession } = Route.useRouteContext();
  useEffect(() => {
    if (noActiveSession)
      toast(t`No active session available or you are not invited`, {
        id: 'no-active-session',
      });
  }, [noActiveSession, t]);

  return (
    <div className='flex min-h-svh flex-col'>
      <header className='landing-header pxl-masthead sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-2 sm:px-4'>
        <div className='flex min-w-0 items-center gap-2'>
          <div className='pxl-crest hidden size-8 shrink-0 items-center justify-center rounded-md sm:flex'>
            <Swords className='size-4' />
          </div>
          <span className='pxl-brand truncate'>Realm Forge</span>
        </div>
        <div className='flex shrink-0 items-center gap-1'>
          <LanguageSwitcher />
          <ThemeSwitcher />
          {auth?.user.isAnonymous && <SignOutButton />}
        </div>
      </header>

      <div className='w-full bg-amber-600 text-center text-2xl text-amber-50 sm:text-2xl'>
        {t`This site is under active development. Sorry for any inconvenience.`}
      </div>
      <main className='landing mx-auto w-full max-w-6xl flex-1 px-4 pb-10 sm:px-6 sm:pb-16'>
        <section className='landing-hero' aria-labelledby='landing-title'>
          <div className='landing-hero-copy'>
            <h1 id='landing-title' className='landing-title font-ornament'>
              {t`Your next adventure starts here`}
            </h1>
            <p className='landing-lead'>
              {t`Draw pixel maps and run live tabletop sessions with your party.`}
            </p>
            <div className='mt-8 flex'>
              {auth ? (
                <Button asChild size='lg' className='landing-action'>
                  <Link to='/dashboard' search={mapBrowsingSearchDefaults}>
                    {t`Open dashboard`}
                  </Link>
                </Button>
              ) : (
                <Button asChild size='lg' className='landing-action'>
                  <Link to='/login'>{t`Sign in`}</Link>
                </Button>
              )}
            </div>
          </div>
          <MapTeaser />
        </section>

        <div className='pxl-scroll landing-content'>
          <div className='landing-banners' aria-hidden='true'>
            {[0, 1, 2, 3, 4].map((banner) => (
              <span className='landing-banner' key={banner}>
                <Sparkle className='landing-banner-emblem' />
              </span>
            ))}
          </div>
          <div className='space-y-12'>
            <section className='mx-auto w-full max-w-4xl'>
              <h2 className='pxl-page-heading mb-4 pb-2 text-3xl'>{t`What is Realm Forge?`}</h2>
              <div className='space-y-4 leading-7'>
                {[
                  t`Realm Forge is built around the way a game master actually works: prepare a world, then run it. You draw maps on a pixel grid, decorate them with tiles, tokens and notes, and keep the GM-only details hidden from the players. When the session starts, everyone joins through a single link and watches the same world update in real time. You don't have to install anything: the whole interface runs in the browser, so you can pick up your work from any machine. Preparation and play are two separate worlds: while preparing, you decide what the players see, and while playing, everyone stays in the same shared view. Tiles, tokens and notes are reusable building blocks: whatever you make once, you can drop onto any of your maps. Realm Forge is designed so the game master can focus on the world, the story and the table, not the technical details. Private notes keep the GM's secrets where they belong: the players never see what you are planning for the next scene.`,
                  t`Everything lives in your account in the browser. Maps, token templates, notes and media are stored for you, so a campaign can span months and still open exactly where you left it. The interface is available in Hungarian and English, and it switches between a parchment daylight theme and a brass-and-stone night theme.`,
                ].map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>

            <FeatureSection title={t`Pixel map editor`}>
              {[
                t`Maps are drawn on a square grid, one cell at a time. Paint tiles with a brush, erase them, and pan or zoom the canvas with a camera that keeps the pixel grid crisp at any scale. The editor works directly on the map, so what you see while preparing is exactly what the table sees while playing.`,
                t`Each map keeps its own size, background and tile data. Start from a blank canvas or open an existing map and keep refining it between sessions. Because the grid cell is the unit of editing, walls, floors and features line up cleanly, and tokens always rest on whole cells.`,
                t`The tile system is the heart of the editor. A tile library holds the individual squares you paint with: floors, walls, water, doors, furniture. Simple tiles are single images, while complex tiles can stack several layers, so a wall with a window or a floor with a rug is one tile, not three.`,
                t`Tiles can be edited in a dedicated dialog, shared between maps, and reused across your account. A map background sits under the grid, so you can set a base texture or image for the whole canvas before any tiles are painted.`,
                t`Game masters can pin private notes directly onto the map. Each note is a marker at a grid position with its own text and optional media, visible only to the GM. It is the digital version of the sticky note on the screen: a reminder about a guard rotation, a hidden door, or a plot hook that fires when the party reaches a room.`,
                t`Notes are managed in a side panel where you can browse, edit and delete them, and they stay attached to the map between sessions.`,
              ]}
            </FeatureSection>

            <FeatureSection title={t`Live game sessions`}>
              {[
                t`A session is a live, shared view of a map. The game master runs the table, players join with their own view, and spectators can watch without interacting. Everyone sees the same map, tokens and fog, and changes propagate in real time, so there is no refresh button and no out-of-sync table.`,
                t`Sessions are joined through a single link. The session screen is a lightweight, full-bleed view designed to be projected or opened on a second device, keeping the preparation interface out of the way while you play.`,
                t`Unexplored areas can be hidden under fog of war. During a session you reveal cells as the party moves, so players only see what their characters have discovered. The fog is part of the shared map view, so it applies to everyone at the table at once.`,
                t`Tokens represent characters, monsters and objects on the map. Place token instances on the grid, move them, and stack them when several occupy the same cell. Each token can carry a character sheet with its own fields, so a token is not just an image but a small data record.`,
                t`Movement paths can be drawn for a token, which is useful for showing ranges, routes and chase sequences during a session.`,
              ]}
            </FeatureSection>

            <FeatureSection title={t`Dashboard`}>
              {[
                t`The dashboard is your overview: all of your maps, token templates and sessions in one place. Search, sort and filter by visibility to find what you are working on, and open any of them directly into the editor or a session.`,
                t`Token templates are the reusable originals behind placed tokens. Build a library of templates with images, names and tags, then drop instances of them onto any map. Tags let you group and filter the library, so a campaign with dozens of monsters stays organised.`,
                t`The template sheet editor covers the full character sheet: fields, values and presentation, edited in a form that mirrors what the table will see.`,
                t`Images used by maps, tiles and tokens are stored as assets in your account. An asset manipulator lets you adjust and prepare images before they go into the game, and the storage is shared, so the same image can back a tile, a token and a note without being uploaded three times.`,
                t`The interface is fully localised in Hungarian and English, and you can switch languages at any time without losing your place. The visual theme follows the same idea: a parchment palette in daylight and brass-and-stone in the dark, with a switcher in the header.`,
              ]}
            </FeatureSection>

            <section className='text-center'>
              <h2 className='pxl-page-heading mb-4 pb-2 text-3xl'>
                {t`Ready to forge your realm?`}
              </h2>
              <p className='mx-auto max-w-[64ch] leading-7'>
                {t`Sign in to open the dashboard and start editing your first map.`}
              </p>
              <div className='mt-6 flex justify-center'>
                {auth ? (
                  <Button asChild size='lg'>
                    <Link to='/dashboard' search={mapBrowsingSearchDefaults}>
                      {t`Open dashboard`}
                    </Link>
                  </Button>
                ) : (
                  <Button asChild size='lg'>
                    <Link to='/login'>{t`Sign in`}</Link>
                  </Button>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function FeatureSection({
  title,
  children,
}: {
  title: string;
  children: string[];
}) {
  return (
    <section className='mx-auto w-full max-w-4xl'>
      <h2 className='pxl-page-heading mb-4 pb-2 text-3xl'>{title}</h2>
      <div className='space-y-4 leading-7'>
        {children.map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </div>
    </section>
  );
}

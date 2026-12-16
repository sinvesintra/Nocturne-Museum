import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'node:path';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  bootstrapFounderAccount,
  createGuestbookEntry,
  deleteArtworkById,
  deleteRoomById,
  getArtistAccountByUid,
  getPublicMuseumSnapshot,
  HttpError,
  importArchiveBundle,
  registerArtistRoom,
  transferRoom,
  upsertArtwork,
  upsertExhibitionConfig,
  upsertRoom,
} from './src/db/museumRepo.ts';

function sendRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  const message = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: message });
}

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT']) || 3000;

  app.use(express.json({ limit: '50mb' }));

  // Public read endpoint for museum catalogue
  app.get('/api/museum', async (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const snapshot = await getPublicMuseumSnapshot();
      res.json(snapshot);
    } catch (error) {
      sendRouteError(res, error, 'Failed to load museum catalogue.');
    }
  });

  // Current authenticated artist profile
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const account = await getArtistAccountByUid(req.user!.uid);
      res.json({ account });
    } catch (error) {
      sendRouteError(res, error, 'Failed to load artist account.');
    }
  });

  // Founder bootstrap (sinvesintra)
  app.post('/api/auth/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const account = await bootstrapFounderAccount(req.user!);
      res.json({ account });
    } catch (error) {
      sendRouteError(res, error, 'Failed to initialize curator account.');
    }
  });

  // Register new artist profile + custom gallery chamber
  app.post('/api/auth/register-room', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { artistName, roomTitle, subtitle, curatorialStatement, aesthetic } =
        req.body ?? {};
      if (!artistName || !roomTitle || !aesthetic) {
        res.status(400).json({ error: 'Artist Name, Gallery Name, and Aesthetic are required.' });
        return;
      }
      const result = await registerArtistRoom(req.user!, {
        artistName: String(artistName),
        roomTitle: String(roomTitle),
        subtitle: String(subtitle ?? ''),
        curatorialStatement: String(curatorialStatement ?? ''),
        aesthetic,
      });
      res.status(201).json(result);
    } catch (error) {
      sendRouteError(res, error, 'Failed to register gallery chamber.');
    }
  });

  // Create or update a gallery room
  app.put('/api/rooms/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const roomId = String(req.params['id'] || '');
      const body = req.body;
      if (!body || typeof body !== 'object' || !body.aesthetic) {
        res.status(400).json({ error: 'Invalid room payload.' });
        return;
      }
      const room = await upsertRoom({ ...body, id: roomId }, req.user!);
      res.json({ room });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save gallery chamber.');
    }
  });

  // Delete a gallery room (artworks cascade delete)
  app.delete('/api/rooms/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const roomId = String(req.params['id'] || '');
      await deleteRoomById(roomId, req.user!);
      res.json({ deleted: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete gallery chamber.');
    }
  });

  // Transfer gallery room ownership
  app.post('/api/rooms/:id/transfer', requireAuth, async (req: AuthRequest, res) => {
    try {
      const roomId = String(req.params['id'] || '');
      const newOwnerUid = String(req.body?.newOwnerUid ?? '').trim();
      const newOwnerHandle = String(req.body?.newOwnerHandle ?? '').trim();
      if (!newOwnerUid || !newOwnerHandle) {
        res.status(400).json({ error: 'New owner UID and handle are required.' });
        return;
      }
      await transferRoom(roomId, newOwnerUid, newOwnerHandle, req.user!);
      res.json({ transferred: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to transfer gallery ownership.');
    }
  });

  // Create or update an artwork
  app.put('/api/artworks/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const artworkId = String(req.params['id'] || '');
      const artwork = req.body?.artwork;
      const sortOrder = Number(req.body?.sortOrder ?? 0);
      const parentRoom = req.body?.parentRoom;
      if (!artwork || typeof artwork !== 'object' || !artwork.roomId) {
        res.status(400).json({ error: 'Invalid artwork payload.' });
        return;
      }
      const saved = await upsertArtwork(
        { ...artwork, id: artworkId },
        Number.isFinite(sortOrder) ? sortOrder : 0,
        req.user!,
        parentRoom
      );
      res.json({ artwork: saved });
    } catch (error) {
      sendRouteError(res, error, 'Failed to save artwork.');
    }
  });

  // Delete an artwork
  app.delete('/api/artworks/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const artworkId = String(req.params['id'] || '');
      await deleteArtworkById(artworkId, req.user!);
      res.json({ deleted: true });
    } catch (error) {
      sendRouteError(res, error, 'Failed to delete artwork.');
    }
  });

  // Record a visitor ledger entry
  app.post('/api/guestbook', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || !body.author || !body.message) {
        res.status(400).json({ error: 'Author and message are required.' });
        return;
      }
      const entry = await createGuestbookEntry(body, req.user!);
      res.status(201).json({ entry });
    } catch (error) {
      sendRouteError(res, error, 'Failed to record visitor ledger entry.');
    }
  });

  // Update global exhibition metadata (founder only)
  app.put('/api/exhibition', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || !body.title) {
        res.status(400).json({ error: 'Invalid exhibition configuration.' });
        return;
      }
      const saved = await upsertExhibitionConfig(body, req.user!);
      res.json({ exhibition: saved });
    } catch (error) {
      sendRouteError(res, error, 'Failed to update exhibition metadata.');
    }
  });

  // Bulk import / migrate museum archive (founder only)
  app.post('/api/admin/import-bundle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || !Array.isArray(body.artworks)) {
        res.status(400).json({ error: 'Invalid museum archive bundle.' });
        return;
      }
      const stats = await importArchiveBundle(body, req.user!);
      res.json(stats);
    } catch (error) {
      sendRouteError(res, error, 'Failed to import museum archive.');
    }
  });

  // API 404 catch-all
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Fondation Nocturne server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start Fondation Nocturne server:', error);
  process.exit(1);
});

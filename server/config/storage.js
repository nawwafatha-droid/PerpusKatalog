const { createClient } = require('@supabase/supabase-js');

const BUCKET = 'perpus';

const EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

let client = null;

function getClient() {
  if (!client) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
      throw new Error('SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi');
    }
    client = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY,
      { auth: { persistSession: false } }
    );
  }
  return client;
}

// Nama file unik, contoh: cover-1733130000000-48213.jpg
function makeName(prefix, mimetype) {
  const ext = EXT[mimetype] || '';
  return `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
}

// Upload buffer ke bucket, kembalikan URL publik
async function uploadBuffer(folder, filename, buffer, contentType) {
  const filePath = `${folder}/${filename}`;

  const { error } = await getClient()
    .storage.from(BUCKET)
    .upload(filePath, buffer, { contentType, upsert: true });

  if (error) throw new Error(error.message);

  const { data } = getClient().storage.from(BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

// Hapus file dari bucket berdasarkan URL publiknya (gagal pun tidak melempar error)
async function removeByUrl(url) {
  if (!url) return;

  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  if (i === -1) return;

  const filePath = decodeURIComponent(url.slice(i + marker.length));

  try {
    await getClient().storage.from(BUCKET).remove([filePath]);
  } catch (err) {
    console.error('removeByUrl:', err.message);
  }
}

module.exports = { uploadBuffer, removeByUrl, makeName };
import { NextRequest, NextResponse } from 'next/server';
import { canAccessStudent, resolveActorContext, supabaseAdmin } from '../../_utils/teacherAuth';

// Files go from the browser straight to storage with a one-time upload link,
// because Vercel rejects request bodies over about 4.5 MB. This route issues
// the link ("start") and records the file once it's uploaded ("finish").

const BUCKET = 'student-materials';
const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

async function authorize(studentId: unknown) {
  const actor = await resolveActorContext();
  if (!actor) return { error: NextResponse.json({ error: 'Unauthorized - Teacher access required' }, { status: 403 }) };
  if (!actor.isSuperAdmin && !actor.permissions.can_manage_materials) {
    return { error: NextResponse.json({ error: 'Unauthorized - Material management permission required' }, { status: 403 }) };
  }
  if (typeof studentId !== 'string' || !studentId) {
    return { error: NextResponse.json({ error: 'Missing student ID' }, { status: 400 }) };
  }
  if (!(await canAccessStudent(actor, studentId))) {
    return { error: NextResponse.json({ error: 'Unauthorized - You can only upload materials for assigned students' }, { status: 403 }) };
  }
  return { studentId };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const auth = await authorize(body.studentId);
    if ('error' in auth) return auth.error;
    const { studentId } = auth;

    const fileType = String(body.fileType || '');
    const extension = ALLOWED_TYPES[fileType];
    if (!extension) {
      return NextResponse.json({ error: 'Only PDFs and images (JPEG, PNG, GIF, WebP) can be uploaded' }, { status: 400 });
    }

    if (body.action === 'start') {
      const path = `${studentId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
      const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error || !data) {
        console.error('Direct upload: sign error', error);
        return NextResponse.json({ error: 'Could not start the upload' }, { status: 500 });
      }
      return NextResponse.json({ success: true, path: data.path, token: data.token });
    }

    if (body.action === 'finish') {
      const path = String(body.path || '');
      const fileName = String(body.fileName || '').slice(0, 200) || `material.${extension}`;
      const prefix = `${studentId}/`;
      if (!path.startsWith(prefix) || path.includes('..') || path.slice(prefix.length).includes('/')) {
        return NextResponse.json({ error: 'Invalid file path' }, { status: 400 });
      }

      // Confirm the file really arrived, and take its size from storage.
      const objectName = path.slice(prefix.length);
      const { data: listed, error: listError } = await supabaseAdmin.storage
        .from(BUCKET)
        .list(studentId, { search: objectName, limit: 1 });
      const stored = listed?.find((item) => item.name === objectName);
      if (listError || !stored) {
        return NextResponse.json({ error: 'The upload did not finish. Please try again.' }, { status: 400 });
      }

      const size = Number((stored.metadata as { size?: number } | null)?.size ?? body.fileSize ?? 0) || null;
      const { data: record, error: dbError } = await supabaseAdmin
        .from('student_materials')
        .insert({
          student_id: studentId,
          file_name: fileName,
          file_path: path,
          file_type: fileType,
          file_size: size,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (dbError) {
        console.error('Direct upload: database error', dbError);
        await supabaseAdmin.storage.from(BUCKET).remove([path]);
        return NextResponse.json({ error: `Database error: ${dbError.message}` }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: { path, record } });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('Direct upload: unexpected error', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

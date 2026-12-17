import { NextRequest, NextResponse } from 'next/server';
import { canAccessStudent, resolveActorContext, supabaseAdmin } from '../_utils/teacherAuth';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId');
    const userEmail = searchParams.get('userEmail');
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    const actor = await resolveActorContext(userEmail);
    if (!actor) {
      return NextResponse.json(
        { error: 'Unauthorized - Teacher access required' },
        { status: 403 }
      );
    }

    if (!actor.isSuperAdmin && !actor.permissions.can_view_analytics) {
      return NextResponse.json(
        { error: 'Unauthorized - Analytics permission required' },
        { status: 403 }
      );
    }

    if (!studentId) {
      return NextResponse.json(
        { error: 'Missing student ID' },
        { status: 400 }
      );
    }

    const hasAccess = await canAccessStudent(actor, studentId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Unauthorized - You can only view habits for assigned students' },
        { status: 403 }
      );
    }

    // all=1 returns about two years of history, for streaks and the weekly view.
    if (searchParams.get('all') === '1') {
      const since = new Date();
      since.setDate(since.getDate() - 730);
      const sinceKey = since.toISOString().slice(0, 10);
      const { data: history, error: historyError } = await supabaseAdmin
        .from('student_habits')
        .select('date')
        .eq('student_id', studentId)
        .gte('date', sinceKey)
        .order('date', { ascending: true });

      if (historyError) {
        return NextResponse.json(
          { error: `Database error: ${historyError.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({ success: true, data: history || [] });
    }

    if (!year || !month) {
      return NextResponse.json(
        { error: 'Missing year or month' },
        { status: 400 }
      );
    }

    const yearNum = parseInt(year);
    const monthNum = parseInt(month);

    // Build date range for the requested month
    const startDate = `${yearNum}-${String(monthNum).padStart(2, '0')}-01`;
    const endYear = monthNum + 1 > 12 ? yearNum + 1 : yearNum;
    const endMonth = monthNum + 1 > 12 ? 1 : monthNum + 1;
    const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;

    console.log('Admin API: Loading habits for student:', studentId, 'month:', `${year}-${month}`);

    const { data: habits, error: habitsError } = await supabaseAdmin
      .from('student_habits')
      .select('*')
      .eq('student_id', studentId)
      .gte('date', startDate)
      .lt('date', endDate)
      .order('date', { ascending: true });

    if (habitsError) {
      console.error('Admin API: Habits query error:', habitsError);
      return NextResponse.json(
        { error: `Database error: ${habitsError.message}` },
        { status: 500 }
      );
    }

    console.log('Admin API: Found', habits?.length || 0, 'habit entries');

    return NextResponse.json({
      success: true,
      data: habits || []
    });

  } catch (error: any) {
    console.error('Admin API: Unexpected error:', error);
    return NextResponse.json(
      { error: `Server error: ${error.message}` },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('userEmail');

    const actor = await resolveActorContext(userEmail);
    if (!actor) {
      return NextResponse.json(
        { error: 'Unauthorized - Teacher access required' },
        { status: 403 }
      );
    }

    if (!actor.isSuperAdmin && !actor.permissions.can_view_analytics) {
      return NextResponse.json(
        { error: 'Unauthorized - Analytics permission required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { studentId, date } = body;
    // completed: true/false sets the day explicitly; leaving it out toggles (older clients).
    const requested: boolean | undefined = typeof body.completed === 'boolean' ? body.completed : undefined;

    if (!studentId || !date) {
      return NextResponse.json(
        { error: 'Missing student ID or date' },
        { status: 400 }
      );
    }

    const hasAccess = await canAccessStudent(actor, studentId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Unauthorized - You can only modify habits for assigned students' },
        { status: 403 }
      );
    }

    console.log('Admin API: Toggling habit for student:', studentId, 'date:', date);

    // Check if habit entry already exists
    const { data: existing, error: checkError } = await supabaseAdmin
      .from('student_habits')
      .select('id')
      .eq('student_id', studentId)
      .eq('date', date)
      .maybeSingle();

    if (checkError) {
      console.error('Admin API: Habit check error:', checkError);
      return NextResponse.json(
        { error: `Database error: ${checkError.message}` },
        { status: 500 }
      );
    }

    const wantCompleted = requested ?? !existing;
    if (wantCompleted === Boolean(existing)) {
      return NextResponse.json({ success: true, completed: wantCompleted });
    }

    if (existing) {
      // Delete existing entry (un-mark the day)
      const { error: deleteError } = await supabaseAdmin
        .from('student_habits')
        .delete()
        .eq('id', existing.id);

      if (deleteError) {
        console.error('Admin API: Habit delete error:', deleteError);
        return NextResponse.json(
          { error: `Database error: ${deleteError.message}` },
          { status: 500 }
        );
      }

      console.log('Admin API: Habit removed for date:', date);

      return NextResponse.json({
        success: true,
        completed: false
      });
    } else {
      // Insert new entry (mark the day)
      const { data: newHabit, error: insertError } = await supabaseAdmin
        .from('student_habits')
        .insert({
          student_id: studentId,
          date,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) {
        console.error('Admin API: Habit insert error:', insertError);
        return NextResponse.json(
          { error: `Database error: ${insertError.message}` },
          { status: 500 }
        );
      }

      console.log('Admin API: Habit added for date:', date);

      return NextResponse.json({
        success: true,
        completed: true,
        data: newHabit
      });
    }

  } catch (error: any) {
    console.error('Admin API: Unexpected error:', error);
    return NextResponse.json(
      { error: `Server error: ${error.message}` },
      { status: 500 }
    );
  }
}

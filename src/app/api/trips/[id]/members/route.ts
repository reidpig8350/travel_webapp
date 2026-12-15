import { NextResponse } from 'next/server';
import { firestore } from '@/lib/firestore';
import { canAccessTrip, requireDbUser, type TripMember } from '@/lib/trips';

function normalizeMembers(data: Record<string, unknown>, currentUserId: string, currentUserEmail: string): TripMember[] {
  let members = Array.isArray(data.members) ? (data.members as TripMember[]) : [];
  if (members.length === 0) {
    const ownerId = String(data.ownerId ?? '');
    const ownerEmail = String(data.ownerEmail ?? (ownerId === currentUserId ? currentUserEmail : ''));
    members = [
      {
        email: ownerEmail.toLowerCase(),
        userId: ownerId,
        role: 'owner',
        addedAt: new Date().toISOString(),
      },
    ];
  }
  return members;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireDbUser();
    const tripRef = firestore.collection('trips').doc(id);
    const snap = await tripRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    const data = snap.data()!;
    if (!canAccessTrip(data, user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const members = normalizeMembers(data, user.id, user.email);
    const isOwner = data.ownerId === user.id;

    return NextResponse.json({
      tripId: id,
      tripName: data.name,
      ownerId: data.ownerId,
      currentUserRole: isOwner ? 'owner' : 'editor',
      isOwner,
      members,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch members' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireDbUser();
    const tripRef = firestore.collection('trips').doc(id);
    const snap = await tripRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    const data = snap.data()!;
    if (!canAccessTrip(data, user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const email = String(body.email ?? '').trim().toLowerCase();

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: '請輸入有效的 Email' }, { status: 400 });
    }

    const members = normalizeMembers(data, user.id, user.email);
    const alreadyMember = members.some(m => m.email?.toLowerCase().trim() === email);
    if (alreadyMember) {
      return NextResponse.json({ error: '該使用者已在旅程成員名單中' }, { status: 409 });
    }

    // 檢查該使用者是否已註冊在 users 集合
    const userSnap = await firestore
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();

    let matchedUser: { id: string; name: string | null; picture: string | null } | null = null;
    if (!userSnap.empty) {
      const uData = userSnap.docs[0].data();
      matchedUser = {
        id: userSnap.docs[0].id,
        name: uData.name ?? null,
        picture: uData.picture ?? null,
      };
    }

    const newMember: TripMember = {
      email,
      userId: matchedUser?.id ?? null,
      name: matchedUser?.name ?? null,
      picture: matchedUser?.picture ?? null,
      role: 'editor',
      addedAt: new Date().toISOString(),
    };

    const updatedMembers = [...members, newMember];
    const existingEmails: string[] = Array.isArray(data.memberEmails)
      ? data.memberEmails.map(e => String(e).toLowerCase().trim())
      : members.map(m => m.email.toLowerCase().trim());

    const updatedEmails = Array.from(new Set([...existingEmails, email]));
    const existingIds: string[] = Array.isArray(data.memberIds)
      ? data.memberIds
      : [String(data.ownerId)];
    const updatedIds = matchedUser ? Array.from(new Set([...existingIds, matchedUser.id])) : existingIds;

    await tripRef.update({
      members: updatedMembers,
      memberEmails: updatedEmails,
      memberIds: updatedIds,
    });

    return NextResponse.json({
      success: true,
      member: newMember,
      members: updatedMembers,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to add member' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireDbUser();
    const tripRef = firestore.collection('trips').doc(id);
    const snap = await tripRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    const data = snap.data()!;
    if (!canAccessTrip(data, user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const targetEmail = String(body.email ?? '').trim().toLowerCase();
    if (!targetEmail) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const isOwner = data.ownerId === user.id;
    const isSelf = user.email.toLowerCase() === targetEmail;

    // 非擁有者只能退出自己，擁有者可以移除任何成員（但不能移除自己）
    if (!isOwner && !isSelf) {
      return NextResponse.json({ error: '僅擁有者可移除其他成員' }, { status: 403 });
    }

    const members = normalizeMembers(data, user.id, user.email);
    const targetMember = members.find(m => m.email?.toLowerCase().trim() === targetEmail);

    if (targetMember?.role === 'owner' || targetMember?.userId === data.ownerId) {
      return NextResponse.json({ error: '無法移除旅程擁有者' }, { status: 400 });
    }

    const updatedMembers = members.filter(m => m.email?.toLowerCase().trim() !== targetEmail);
    const updatedEmails = Array.isArray(data.memberEmails)
      ? (data.memberEmails as string[]).filter(e => String(e).toLowerCase().trim() !== targetEmail)
      : updatedMembers.map(m => m.email.toLowerCase().trim());

    const updatedIds = targetMember?.userId && Array.isArray(data.memberIds)
      ? (data.memberIds as string[]).filter(id => id !== targetMember.userId)
      : (data.memberIds ?? [data.ownerId]);

    await tripRef.update({
      members: updatedMembers,
      memberEmails: updatedEmails,
      memberIds: updatedIds,
    });

    return NextResponse.json({
      success: true,
      members: updatedMembers,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to remove member' },
      { status: 500 }
    );
  }
}

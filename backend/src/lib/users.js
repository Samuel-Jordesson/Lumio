const prisma = require('./prisma');

// ATENÇÃO: no schema os nomes das relações estão trocados em relação ao sentido
// que o produto usa. `User.following` são as linhas Follow em que o usuário é o
// `followingId` — ou seja, quem SEGUE ele (seus seguidores). E `User.followers`
// são as linhas em que ele é o `followerId` — quem ele segue. Este módulo é o
// único lugar que precisa saber disso; o resto do código fala em
// followersCount/followingCount no sentido normal.
const userStatsSelect = {
  id: true,
  name: true,
  username: true,
  avatar: true,
  bio: true,
  xp: true,
  _count: {
    select: {
      following: true, // seguidores
      followers: true, // seguindo
      posts: true
    }
  }
};

// Descobre em UMA query quais desses usuários o usuário atual já segue, em vez
// de um findUnique por linha.
async function followedUserIds(currentUserId, userIds) {
  if (userIds.length === 0) return new Set();

  const follows = await prisma.follow.findMany({
    where: { followerId: currentUserId, followingId: { in: userIds } },
    select: { followingId: true }
  });

  return new Set(follows.map((follow) => follow.followingId));
}

function serializeUser(user, followedIds) {
  const { _count, ...rest } = user;

  return {
    ...rest,
    followersCount: _count.following,
    followingCount: _count.followers,
    postsCount: _count.posts,
    isFollowing: followedIds.has(user.id)
  };
}

async function serializeUsers(users, currentUserId) {
  const followedIds = await followedUserIds(currentUserId, users.map((user) => user.id));
  return users.map((user) => serializeUser(user, followedIds));
}

module.exports = { userStatsSelect, followedUserIds, serializeUsers };

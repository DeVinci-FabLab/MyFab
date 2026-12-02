// Tests des endpoints de modération ajoutés dans api/user.js
// (fiche d'activité + note interne). Fichier dédié pour ne pas alourdir user.test.js.
const userApi = require("../../api/user");

function authMock(allowed) {
  return { validateUserAuth: async () => allowed };
}

describe("GET /api/user/:id/tickets", () => {
  test("400 si id non numérique", async () => {
    const res = await userApi.getUserTickets({
      userId: 1,
      params: { id: "abc" },
    });
    expect(res.code).toBe(400);
  });

  test("401 sans utilisateur", async () => {
    const res = await userApi.getUserTickets({
      userId: null,
      params: { id: "2" },
    });
    expect(res.code).toBe(401);
  });

  test("403 sans permission viewUsers", async () => {
    const res = await userApi.getUserTickets({
      userId: 1,
      params: { id: "2" },
      userAuthorization: authMock(false),
    });
    expect(res.code).toBe(403);
  });

  test("200 + liste des demandes", async () => {
    const data = {
      userId: 1,
      params: { id: "2" },
      userAuthorization: authMock(true),
      app: {
        db: {},
        executeQuery: async () => [
          null,
          [{ id: 10, projectType: "PIX", statusName: "Ouvert" }],
        ],
      },
    };
    const res = await userApi.getUserTickets(data);
    expect(res.code).toBe(200);
    expect(res.type).toBe("json");
    expect(res.json[0].id).toBe(10);
  });
});

describe("PUT /api/user/:id/note", () => {
  test("401 sans utilisateur", async () => {
    const res = await userApi.putUserNote({
      userId: null,
      params: { id: "2" },
    });
    expect(res.code).toBe(401);
  });

  test("403 sans permission manageUser", async () => {
    const res = await userApi.putUserNote({
      userId: 1,
      params: { id: "2" },
      userAuthorization: authMock(false),
    });
    expect(res.code).toBe(403);
  });

  // Mock qui n'accorde que les permissions listées (simule un rôle réel)
  function roleMock(perms) {
    return {
      validateUserAuth: async (app, userId, authName) =>
        perms.includes(authName),
    };
  }
  function noteData(perms, queries) {
    return {
      userId: 1,
      params: { id: "2" },
      body: { note: "test" },
      userAuthorization: roleMock(perms),
      app: {
        db: {},
        executeQuery: async (db, query) => {
          queries.push(query);
          return [null, []];
        },
      },
    };
  }

  test("403 pour un Agent MyFab (viewUsers seul) et aucune écriture", async () => {
    const queries = [];
    const res = await userApi.putUserNote(
      noteData(["viewUsers", "myFabAgent"], queries),
    );
    expect(res.code).toBe(403);
    expect(queries.length).toBe(0);
  });

  test("200 pour un Moderateur (manageUser)", async () => {
    const res = await userApi.putUserNote(
      noteData(["viewUsers", "manageUser", "changeUserRole", "myFabAgent"], []),
    );
    expect(res.code).toBe(200);
  });

  test("200 pour un Administrateur", async () => {
    const res = await userApi.putUserNote(
      noteData(
        [
          "viewUsers",
          "manageUser",
          "changeUserRole",
          "changeUserProtectedRole",
          "myFabAgent",
        ],
        [],
      ),
    );
    expect(res.code).toBe(200);
  });

  test("200 + met à jour la note ET la journalise", async () => {
    const queries = [];
    const data = {
      userId: 1,
      params: { id: "2" },
      body: { note: "À surveiller" },
      userAuthorization: authMock(true),
      app: {
        db: {},
        executeQuery: async (db, query, options) => {
          queries.push(query);
          return [null, []];
        },
      },
    };
    const res = await userApi.putUserNote(data);
    expect(res.code).toBe(200);
    expect(queries.some((q) => q.includes("UPDATE users"))).toBe(true);
    expect(queries.some((q) => q.includes("log_userschange"))).toBe(true);
  });
});

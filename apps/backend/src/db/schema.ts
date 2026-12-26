export type TableDefinition = {
  create: string;
  columns: Record<string, string>;
};

export const tables: Record<string, TableDefinition> = {
  users: {
    create: `
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('viewer', 'operator', 'admin', 'owner') NOT NULL,
        session_version INT UNSIGNED NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(255) NOT NULL',
      password_hash: 'VARCHAR(255) NOT NULL',
      role: "ENUM('viewer', 'operator', 'admin', 'owner') NOT NULL",
      session_version: 'INT UNSIGNED NOT NULL DEFAULT 1',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  proxmox_connections: {
    create: `
      CREATE TABLE IF NOT EXISTS proxmox_connections (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        api_url TEXT NOT NULL,
        username VARCHAR(255) NOT NULL,
        token_id VARCHAR(255) NOT NULL,
        encrypted_token TEXT NOT NULL,
        encrypted_console_password TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(255) NOT NULL',
      api_url: 'TEXT NOT NULL',
      username: 'VARCHAR(255) NOT NULL',
      token_id: 'VARCHAR(255) NOT NULL',
      encrypted_token: 'TEXT NOT NULL',
      encrypted_console_password: 'TEXT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  synology_connections: {
    create: `
      CREATE TABLE IF NOT EXISTS synology_connections (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        api_url TEXT NOT NULL,
        username VARCHAR(255) NOT NULL,
        encrypted_password TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(255) NOT NULL',
      api_url: 'TEXT NOT NULL',
      username: 'VARCHAR(255) NOT NULL',
      encrypted_password: 'TEXT NOT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  home_assistant_connections: {
    create: `
      CREATE TABLE IF NOT EXISTS home_assistant_connections (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        api_url TEXT NOT NULL,
        encrypted_token TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(255) NOT NULL',
      api_url: 'TEXT NOT NULL',
      encrypted_token: 'TEXT NOT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  ssh_servers: {
    create: `
      CREATE TABLE IF NOT EXISTS ssh_servers (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        host VARCHAR(255) NOT NULL,
        port INT UNSIGNED NOT NULL DEFAULT 22,
        username VARCHAR(255) NOT NULL,
        auth_type ENUM('password', 'key') NOT NULL,
        encrypted_password TEXT NULL,
        encrypted_private_key MEDIUMTEXT NULL,
        encrypted_passphrase TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(255) NOT NULL',
      host: 'VARCHAR(255) NOT NULL',
      port: 'INT UNSIGNED NOT NULL DEFAULT 22',
      username: 'VARCHAR(255) NOT NULL',
      auth_type: "ENUM('password', 'key') NOT NULL",
      encrypted_password: 'TEXT NULL',
      encrypted_private_key: 'MEDIUMTEXT NULL',
      encrypted_passphrase: 'TEXT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  activity_logs: {
    create: `
      CREATE TABLE IF NOT EXISTS activity_logs (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NULL,
        action VARCHAR(255) NOT NULL,
        target_system VARCHAR(255) NOT NULL,
        result VARCHAR(255) NOT NULL,
        error_message TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      user_id: 'VARCHAR(36) NULL',
      action: 'VARCHAR(255) NOT NULL',
      target_system: 'VARCHAR(255) NOT NULL',
      result: 'VARCHAR(255) NOT NULL',
      error_message: 'TEXT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  projects: {
    create: `
      CREATE TABLE IF NOT EXISTS projects (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        description TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      name: 'VARCHAR(120) NOT NULL',
      description: 'TEXT NULL',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  work_packages: {
    create: `
      CREATE TABLE IF NOT EXISTS work_packages (
        id VARCHAR(36) PRIMARY KEY,
        project_id VARCHAR(36) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        status ENUM('new', 'in_progress', 'waiting', 'done') NOT NULL DEFAULT 'new',
        priority ENUM('low', 'normal', 'high') NOT NULL DEFAULT 'normal',
        due_date DATE NULL,
        assignee_id VARCHAR(36) NULL,
        position INT UNSIGNED NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_work_packages_board (project_id, status, position),
        CONSTRAINT fk_work_packages_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
        CONSTRAINT fk_work_packages_assignee FOREIGN KEY (assignee_id) REFERENCES users (id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      project_id: 'VARCHAR(36) NOT NULL',
      title: 'VARCHAR(200) NOT NULL',
      description: 'TEXT NULL',
      status: "ENUM('new', 'in_progress', 'waiting', 'done') NOT NULL DEFAULT 'new'",
      priority: "ENUM('low', 'normal', 'high') NOT NULL DEFAULT 'normal'",
      due_date: 'DATE NULL',
      assignee_id: 'VARCHAR(36) NULL',
      position: 'INT UNSIGNED NOT NULL DEFAULT 0',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  wiki_pages: {
    create: `
      CREATE TABLE IF NOT EXISTS wiki_pages (
        id VARCHAR(36) PRIMARY KEY,
        parent_id VARCHAR(36) NULL,
        title VARCHAR(200) NOT NULL,
        content MEDIUMTEXT NOT NULL,
        position INT UNSIGNED NOT NULL DEFAULT 0,
        version INT UNSIGNED NOT NULL DEFAULT 1,
        updated_by VARCHAR(36) NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_wiki_pages_parent (parent_id, position),
        CONSTRAINT fk_wiki_pages_parent FOREIGN KEY (parent_id) REFERENCES wiki_pages (id) ON DELETE SET NULL,
        CONSTRAINT fk_wiki_pages_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      id: 'VARCHAR(36) NOT NULL',
      parent_id: 'VARCHAR(36) NULL',
      title: 'VARCHAR(200) NOT NULL',
      content: 'MEDIUMTEXT NOT NULL',
      position: 'INT UNSIGNED NOT NULL DEFAULT 0',
      version: 'INT UNSIGNED NOT NULL DEFAULT 1',
      updated_by: 'VARCHAR(36) NULL',
      updated_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
      created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
    }
  },
  favorites: {
    create: `
      CREATE TABLE IF NOT EXISTS favorites (
        user_id VARCHAR(36) NOT NULL,
        connection_id VARCHAR(36) NOT NULL,
        entity_id VARCHAR(255) NOT NULL,
        PRIMARY KEY (user_id, connection_id, entity_id),
        CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        CONSTRAINT fk_favorites_connection FOREIGN KEY (connection_id) REFERENCES home_assistant_connections (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `,
    columns: {
      user_id: 'VARCHAR(36) NOT NULL',
      connection_id: 'VARCHAR(36) NOT NULL',
      entity_id: 'VARCHAR(255) NOT NULL'
    }
  }
};

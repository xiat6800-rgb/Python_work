-- 制作配信（追加仕様 6.2）と配信コメント（追加仕様 6.3）のテーブル。
-- 現行SQLには未反映だったため、このファイルで追加する。
-- MySQL 8.0 は ADD COLUMN IF NOT EXISTS に対応していないため、
-- information_schema で列の存在を判定してから追加する（再実行しても壊れない）。

-- 管理者の非公開化。作品の公開状態（draft/listed/sold/cancelled）はそのまま保持し、
-- 非公開だけを hidden_at で表現する。
SET @ddl = (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE artworks ADD COLUMN hidden_at DATETIME NULL',
    'DO 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'artworks' AND COLUMN_NAME = 'hidden_at');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE artworks ADD COLUMN hidden_reason VARCHAR(200) NULL',
    'DO 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'artworks' AND COLUMN_NAME = 'hidden_reason');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 取消の操作記録。理由と操作者を残し、落札結果には影響させない。
SET @ddl = (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE auctions ADD COLUMN cancel_reason VARCHAR(200) NULL',
    'DO 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'auctions' AND COLUMN_NAME = 'cancel_reason');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE auctions ADD COLUMN cancelled_by BIGINT UNSIGNED NULL',
    'DO 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'auctions' AND COLUMN_NAME = 'cancelled_by');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS live_stream (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    artwork_id BIGINT UNSIGNED NOT NULL UNIQUE,
    author_id BIGINT UNSIGNED NOT NULL,
    status ENUM('prepared','live','paused','ended') NOT NULL DEFAULT 'prepared',
    draw_deadline DATETIME NULL,
    started_at DATETIME NULL,
    paused_at DATETIME NULL,
    ended_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_live_stream_artwork
        FOREIGN KEY (artwork_id)
        REFERENCES artworks(id),

    CONSTRAINT fk_live_stream_author
        FOREIGN KEY (author_id)
        REFERENCES users(id),

    INDEX idx_live_stream_status (status)
);

CREATE TABLE IF NOT EXISTS stream_comment (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    stream_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(200) NOT NULL,
    status ENUM('visible','hidden','deleted') NOT NULL DEFAULT 'visible',
    handled_by BIGINT UNSIGNED NULL,
    handled_at DATETIME NULL,
    handle_reason VARCHAR(200) NULL,
    body_purge_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_stream_comment_stream
        FOREIGN KEY (stream_id)
        REFERENCES live_stream(id),

    CONSTRAINT fk_stream_comment_user
        FOREIGN KEY (user_id)
        REFERENCES users(id),

    INDEX idx_stream_comment_stream (stream_id),
    INDEX idx_stream_comment_user (user_id)
);

-- 監査記録には本文を複製しない。本文消去後も操作履歴だけを保持する。
CREATE TABLE IF NOT EXISTS stream_comment_audit (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    comment_id BIGINT UNSIGNED NOT NULL,
    action ENUM('delete','hide') NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(200) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_comment_audit_comment
        FOREIGN KEY (comment_id)
        REFERENCES stream_comment(id),

    CONSTRAINT fk_comment_audit_actor
        FOREIGN KEY (actor_id)
        REFERENCES users(id),

    INDEX idx_comment_audit_comment (comment_id)
);

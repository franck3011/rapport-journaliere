-- ============================================================================
-- RESTRICTIONS DU BUCKET company-assets
--
-- À exécuter MANUELLEMENT dans le SQL Editor.
-- Idempotent.
--
-- Le bucket reçoit les logos, les filigranes et les pièces jointes de la
-- discussion. Sans restriction, n'importe quel type de fichier (HTML, SVG,
-- exécutable) pouvait y être déposé.
-- ============================================================================

update storage.buckets
set file_size_limit = 10485760, -- 10 Mo
    allowed_mime_types = array[
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/csv',
      'text/plain'
    ]
where id = 'company-assets';

-- Vérification : les deux colonnes doivent être renseignées.
-- select id, public, file_size_limit, allowed_mime_types
-- from storage.buckets where id = 'company-assets';

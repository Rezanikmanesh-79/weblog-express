import React, { useState } from "react";
import { useTranslation } from "adminjs";
import { DropZone, FormGroup, FormMessage, Label } from "@adminjs/design-system";
 
const MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB per image
 
// Multiple image upload shown on the Post form.
// The chosen files travel in the virtual property "uploadedImages";
// admin.ts saves them to the uploads folder and creates PostImage rows.
const ImagesEdit = ({ property, record, onChange }) => {
  const { translateProperty } = useTranslation();
  const [files, setFiles] = useState([]);
  const error = record.errors?.[property.path];
 
  const handleChange = (selected) => {
    setFiles(selected);
    onChange(property.path, selected);
  };
 
  return (
    <FormGroup error={Boolean(error)}>
      <Label>{translateProperty(property.label, property.resourceId)}</Label>
      <DropZone
        multiple
        files={files}
        onChange={handleChange}
        validate={{ mimeTypes: MIME_TYPES, maxSize: MAX_SIZE }}
      />
      {error && <FormMessage>{error.message}</FormMessage>}
    </FormGroup>
  );
};
 
export default ImagesEdit;
 
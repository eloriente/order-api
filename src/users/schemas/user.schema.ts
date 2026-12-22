import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Role } from '../../auth/auth-user.interface';

export enum USER_STATUS {
  PENDING = 'pending',
  ACTIVE = 'active',
}

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ type: String, enum: Object.values(Role), default: Role.CUSTOMER })
  role!: Role;

  @Prop({
    type: String,
    enum: Object.values(USER_STATUS),
    default: USER_STATUS.PENDING,
  })
  status!: USER_STATUS;
}
export const UserSchema = SchemaFactory.createForClass(User);
